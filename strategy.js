/* Golf Game Plan — dynamic strategy engine.
 * Every recommendation is driven by the active player's bag:
 *   clubs (in-bag full yardages + punch yardages), targetMin/targetMax window,
 *   striking club sweet spot, punch gap, and the playing condition.
 */
(function (root) {
  "use strict";

  var CONDITIONS = {
    "calm": { label: "Calm", factor: 1.0, punch: false },
    "into-wind": { label: "Into Wind", factor: 1.10, punch: true },
    "downwind": { label: "Downwind", factor: 0.92, punch: false },
    "low-punch": { label: "Low Punch", factor: 1.0, punch: true }
  };

  function num(v, d) { var n = Number(v); return isFinite(n) ? n : d; }
  function r(n) { return Math.round(n); }

  function conditionInfo(c) { return CONDITIONS[c] || CONDITIONS.calm; }

  /** In-bag clubs with a positive full yardage, longest first. */
  function activeClubs(bag) {
    var gap = num(bag.punchGap, 20);
    return (bag.clubs || [])
      .filter(function (c) { return c && c.inBag !== false && num(c.full, 0) > 0; })
      .map(function (c) {
        var full = num(c.full, 0);
        var custom = c.punch !== null && c.punch !== undefined && c.punch !== "" && isFinite(Number(c.punch));
        var punch = custom ? Number(c.punch) : Math.max(0, full - gap);
        return { id: c.id, name: c.name, full: full, punch: punch, punchCustom: custom };
      })
      .sort(function (a, b) { return b.full - a.full; });
  }

  function sweetSpot(bag) {
    var clubs = activeClubs(bag);
    var sc = clubs.filter(function (c) { return c.id === bag.strikingClubId; })[0];
    var min = num(bag.targetMin, 90), max = num(bag.targetMax, 120);
    if (sc) return sc.full;
    return (min + max) / 2;
  }

  /** Closest full-shot club to a (plays-like) distance. Tie -> the longer club. */
  function closestFull(clubs, dist) {
    var best = null;
    clubs.forEach(function (c) {
      if (!best) { best = c; return; }
      var d = Math.abs(c.full - dist), bd = Math.abs(best.full - dist);
      if (d < bd - 0.001 || (Math.abs(d - bd) <= 0.001 && c.full > best.full)) best = c;
    });
    return best;
  }

  /** Punch option: a club whose punch carry is closest to dist, preferring a club
   *  that is longer than the distance (a higher club punched down). */
  function closestPunch(clubs, dist) {
    var pool = clubs.filter(function (c) { return c.punch > 0 && !/^driver$/i.test(c.name) && c.full <= 215; });
    if (!pool.length) pool = clubs.filter(function (c) { return c.punch > 0; });
    if (!pool.length) return null;
    var down = pool.filter(function (c) { return c.full >= dist - 2; });
    var use = down.length ? down : pool;
    var best = null;
    use.forEach(function (c) {
      if (!best) { best = c; return; }
      var d = Math.abs(c.punch - dist), bd = Math.abs(best.punch - dist);
      if (d < bd - 0.001 || (Math.abs(d - bd) <= 0.001 && c.full > best.full)) best = c;
    });
    return best;
  }

  function approachText(clubs, leaveActual, leavePlays, cond) {
    var full = closestFull(clubs, leavePlays);
    var punch = closestPunch(clubs, leavePlays);
    var preferPunch = conditionInfo(cond).punch;
    var parts = [];
    if (full) parts.push({ kind: "full", text: "Full " + full.name + " (~" + full.full + ")", club: full.name, yards: full.full });
    if (punch && (!full || punch.id !== full.id || punch.punch !== punch.full)) {
      parts.push({ kind: "punch", text: "Punch " + punch.name + " (~" + punch.punch + ")", club: punch.name, yards: punch.punch });
    }
    if (preferPunch) parts.sort(function (a, b) { return a.kind === b.kind ? 0 : a.kind === "punch" ? -1 : 1; });
    return {
      full: full, punch: punch, preferPunch: preferPunch,
      text: parts.map(function (p) { return p.text; }).join(" or ")
    };
  }

  function windowStatus(leave, min, max) {
    if (leave >= min && leave <= max) return "In Window";
    if (leave >= min - 15 && leave <= max + 15) return "Close";
    return null;
  }

  function fmtLeave(leaveActual, leavePlays, cond) {
    var ci = conditionInfo(cond);
    var s = "Leaves ~" + r(leaveActual) + " yds";
    if (ci.factor !== 1) s += " (plays like ~" + r(leavePlays) + ")";
    return s;
  }

  function planPar3(yards, clubs, bag, cond) {
    var ci = conditionInfo(cond);
    var plays = yards * ci.factor;
    var full = closestFull(clubs, plays);
    var punch = closestPunch(clubs, plays);
    var steps = [];
    var primaryPunch = ci.punch && punch;
    if (primaryPunch) {
      steps.push({ label: "Tee", text: "Punch " + punch.name + " (~" + punch.punch + " yds)", club: punch.name });
      if (full) steps.push({ label: "Full-swing option", text: "Full " + full.name + " (~" + full.full + " yds)", club: full.name });
    } else {
      if (full) steps.push({ label: "Tee", text: "Full " + full.name + " (~" + full.full + " yds)", club: full.name });
      if (punch && (!full || punch.id !== full.id)) steps.push({ label: "Punch option", text: "Punch " + punch.name + " (~" + punch.punch + " yds)", club: punch.name });
    }
    var math = "Par 3 · " + yards + " yds" + (ci.factor !== 1 ? " · plays like ~" + r(plays) + " (" + ci.label + ")" : "") +
      " → " + (primaryPunch ? "Punch " + punch.name + " (~" + punch.punch + ")" + (full ? " · Full option " + full.name : "")
        : (full ? "Full " + full.name + " (~" + full.full + ")" : "") + (punch && (!full || punch.id !== full.id) ? " · Punch option " + punch.name + " (~" + punch.punch + ")" : ""));
    return {
      status: primaryPunch ? "Punch Shot" : "Full Approach",
      teeClub: primaryPunch ? "Punch " + punch.name : (full ? full.name : "—"),
      teeClubShort: primaryPunch ? "P " + punch.name : (full ? full.name : "—"),
      leave: 0,
      leavePlays: 0,
      steps: steps,
      math: math,
      alternate: null,
      aggressive: null,
      approach: null
    };
  }

  function planPar4(yards, clubs, bag, cond) {
    var ci = conditionInfo(cond);
    var min = num(bag.targetMin, 90), max = num(bag.targetMax, 120);
    var sweet = sweetSpot(bag);
    var plays = yards * ci.factor;
    var longest = clubs[0];

    // Tee-shot candidates: clubs that do not fly past the hole.
    var cands = clubs.map(function (c) {
      var leavePlays = plays - c.full;
      var leaveActual = yards - c.full / ci.factor;
      return { club: c, leavePlays: leavePlays, leaveActual: leaveActual };
    }).filter(function (x) { return x.leavePlays > 0; });

    var inWin = cands.filter(function (x) { return x.leavePlays >= min && x.leavePlays <= max; });
    inWin.sort(function (a, b) {
      var d = Math.abs(a.leavePlays - sweet) - Math.abs(b.leavePlays - sweet);
      if (Math.abs(d) > 0.001) return d;
      return b.club.full - a.club.full; // tie: longer / more comfortable tee club
    });

    if (inWin.length) {
      var best = inWin[0];
      var alt = inWin[1] || null;
      var ap = approachText(clubs, best.leaveActual, best.leavePlays, cond);
      var st = windowStatus(best.leavePlays, min, max);
      var math = "Tee: " + best.club.name + " (~" + best.club.full + " yds) → " + fmtLeave(best.leaveActual, best.leavePlays, cond) +
        " (" + st + ") → Approach: " + ap.text;
      var altText = null;
      if (alt) {
        altText = "Safe alternate: " + alt.club.name + " (~" + alt.club.full + ") → " + fmtLeave(alt.leaveActual, alt.leavePlays, cond) +
          " → " + approachText(clubs, alt.leaveActual, alt.leavePlays, cond).text;
      }
      return {
        status: st, teeClub: best.club.name, teeClubShort: best.club.name,
        leave: r(best.leaveActual), leavePlays: r(best.leavePlays),
        steps: [
          { label: "Tee", text: best.club.name + " (~" + best.club.full + " yds)", club: best.club.name },
          { label: "Leaves", text: fmtLeave(best.leaveActual, best.leavePlays, cond) + " · " + st },
          { label: "Approach", text: ap.text }
        ],
        math: math, alternate: altText, aggressive: null, approach: ap.text
      };
    }

    // Short hole: the hole itself is inside or near the window, or every tee club leaves less than the window.
    var longestLeave = longest ? plays - longest.full : plays;
    if (plays <= max + 15 || (cands.length && longestLeave < min && plays <= longest.full + max)) {
      // Can a short tee club still leave the window?
      var shortLeave = cands.filter(function (x) { return x.leavePlays >= min && x.leavePlays <= max; });
      if (!shortLeave.length && plays <= max + 15) {
        var ap3 = approachText(clubs, yards, plays, cond);
        return {
          status: "Reachable", teeClub: ap3.preferPunch && ap3.punch ? "Punch " + ap3.punch.name : (ap3.full ? ap3.full.name : "—"),
          teeClubShort: ap3.full ? ap3.full.name : "—",
          leave: 0, leavePlays: 0,
          steps: [{ label: "Tee", text: "Play it like a long approach: " + ap3.text }],
          math: "Short par 4 · " + yards + " yds → tee shot plays to the green: " + ap3.text,
          alternate: null, aggressive: null, approach: ap3.text
        };
      }
    }

    if (longest && longestLeave > max) {
      // Long par 4: longest tee club, then a full second shot that ideally leaves the window, else approaches the green.
      var tee = longest;
      var afterTeeActual = yards - tee.full / ci.factor;
      var afterTeePlays = longestLeave;
      // Second shot options: lay up to the window if the remaining distance is long.
      var layups = clubs.map(function (c) {
        var lp = afterTeePlays - c.full;
        return { club: c, leavePlays: lp, leaveActual: afterTeeActual - c.full / ci.factor };
      }).filter(function (x) { return x.leavePlays >= min && x.leavePlays <= max; });
      layups.sort(function (a, b) { return Math.abs(a.leavePlays - sweet) - Math.abs(b.leavePlays - sweet); });

      var secondReaches = afterTeePlays <= longest.full + 10;
      if (secondReaches && afterTeePlays <= max + 40) {
        var ap2 = approachText(clubs, afterTeeActual, afterTeePlays, cond);
        var st2 = windowStatus(afterTeePlays, min, max) || "Full Approach";
        return {
          status: st2 === "Close" ? "Close" : "Full Approach",
          teeClub: tee.name, teeClubShort: tee.name,
          leave: r(afterTeeActual), leavePlays: r(afterTeePlays),
          steps: [
            { label: "Tee", text: tee.name + " (~" + tee.full + " yds)", club: tee.name },
            { label: "Leaves", text: fmtLeave(afterTeeActual, afterTeePlays, cond) },
            { label: "2nd shot", text: "Approach: " + ap2.text }
          ],
          math: "Tee: " + tee.name + " (~" + tee.full + " yds) → " + fmtLeave(afterTeeActual, afterTeePlays, cond) + " → 2nd shot approach: " + ap2.text,
          alternate: null, aggressive: null, approach: ap2.text
        };
      }
      if (layups.length) {
        var ly = layups[0];
        var apL = approachText(clubs, ly.leaveActual, ly.leavePlays, cond);
        var goFor = secondReaches ? "Aggressive option: go for the green with " + approachText(clubs, afterTeeActual, afterTeePlays, cond).text + " from ~" + r(afterTeeActual) + " yds." : null;
        return {
          status: "Layup",
          teeClub: tee.name, teeClubShort: tee.name,
          leave: r(afterTeeActual), leavePlays: r(afterTeePlays),
          steps: [
            { label: "Tee", text: tee.name + " (~" + tee.full + " yds)", club: tee.name },
            { label: "2nd shot", text: "Lay up with " + ly.club.name + " (~" + ly.club.full + " yds) → " + fmtLeave(ly.leaveActual, ly.leavePlays, cond) + " (In Window)" },
            { label: "Approach", text: apL.text }
          ],
          math: "Tee: " + tee.name + " (~" + tee.full + ") → ~" + r(afterTeeActual) + " left → Lay up " + ly.club.name + " (~" + ly.club.full + ") → " +
            fmtLeave(ly.leaveActual, ly.leavePlays, cond) + " (In Window) → Approach: " + apL.text,
          alternate: null, aggressive: goFor, approach: apL.text
        };
      }
      var apF = approachText(clubs, afterTeeActual, afterTeePlays, cond);
      return {
        status: secondReaches ? "Full Approach" : "Layup",
        teeClub: tee.name, teeClubShort: tee.name,
        leave: r(afterTeeActual), leavePlays: r(afterTeePlays),
        steps: [
          { label: "Tee", text: tee.name + " (~" + tee.full + " yds)", club: tee.name },
          { label: "Leaves", text: fmtLeave(afterTeeActual, afterTeePlays, cond) },
          { label: "2nd shot", text: apF.text }
        ],
        math: "Tee: " + tee.name + " (~" + tee.full + " yds) → " + fmtLeave(afterTeeActual, afterTeePlays, cond) + " → 2nd shot: " + apF.text,
        alternate: null, aggressive: null, approach: apF.text
      };
    }

    // Gap between clubs: no tee club lands inside the window. Pick the leave closest to the window.
    var bestGap = null;
    cands.forEach(function (x) {
      var miss = x.leavePlays < min ? min - x.leavePlays : x.leavePlays - max;
      if (!bestGap || miss < bestGap.miss - 0.001 || (Math.abs(miss - bestGap.miss) <= 0.001 && x.club.full > bestGap.club.full)) {
        bestGap = { club: x.club, leavePlays: x.leavePlays, leaveActual: x.leaveActual, miss: miss };
      }
    });
    if (!bestGap) {
      var apG = approachText(clubs, yards, plays, cond);
      return {
        status: "Reachable", teeClub: apG.full ? apG.full.name : "—", teeClubShort: apG.full ? apG.full.name : "—",
        leave: 0, leavePlays: 0,
        steps: [{ label: "Tee", text: apG.text }],
        math: "Tee shot to the green: " + apG.text, alternate: null, aggressive: null, approach: apG.text
      };
    }
    var stG = windowStatus(bestGap.leavePlays, min, max) || "Close";
    var apB = approachText(clubs, bestGap.leaveActual, bestGap.leavePlays, cond);
    return {
      status: stG, teeClub: bestGap.club.name, teeClubShort: bestGap.club.name,
      leave: r(bestGap.leaveActual), leavePlays: r(bestGap.leavePlays),
      steps: [
        { label: "Tee", text: bestGap.club.name + " (~" + bestGap.club.full + " yds)", club: bestGap.club.name },
        { label: "Leaves", text: fmtLeave(bestGap.leaveActual, bestGap.leavePlays, cond) + " · " + stG },
        { label: "Approach", text: apB.text }
      ],
      math: "Tee: " + bestGap.club.name + " (~" + bestGap.club.full + " yds) → " + fmtLeave(bestGap.leaveActual, bestGap.leavePlays, cond) +
        " (" + stG + ", closest to your " + min + "–" + max + " window) → Approach: " + apB.text,
      alternate: null, aggressive: null, approach: apB.text
    };
  }

  function planPar5(yards, clubs, bag, cond) {
    var ci = conditionInfo(cond);
    var min = num(bag.targetMin, 90), max = num(bag.targetMax, 120);
    var sweet = sweetSpot(bag);
    var plays = yards * ci.factor;
    var longest = clubs[0];
    var second = clubs[1] || clubs[0];

    // 3-shot plan: tee club + layup club, combined, leaves the window.
    var pairs = [];
    clubs.forEach(function (t) {
      clubs.forEach(function (l) {
        var leavePlays = plays - t.full - l.full;
        if (leavePlays >= min && leavePlays <= max && t.full >= l.full) {
          pairs.push({ tee: t, layup: l, leavePlays: leavePlays, leaveActual: yards - (t.full + l.full) / ci.factor });
        }
      });
    });
    pairs.sort(function (a, b) {
      // Prefer the longest tee club (position off the tee), then leave closest to sweet spot.
      if (b.tee.full !== a.tee.full) return b.tee.full - a.tee.full;
      var d = Math.abs(a.leavePlays - sweet) - Math.abs(b.leavePlays - sweet);
      if (Math.abs(d) > 0.001) return d;
      return b.layup.full - a.layup.full;
    });

    var reachable = longest && second && (longest.full + second.full) >= plays - 10;

    var result;
    if (pairs.length) {
      var p = pairs[0];
      var ap = approachText(clubs, p.leaveActual, p.leavePlays, cond);
      var altPair = null;
      for (var i = 1; i < pairs.length; i++) {
        if (pairs[i].tee.id !== p.tee.id || pairs[i].layup.id !== p.layup.id) { altPair = pairs[i]; break; }
      }
      result = {
        status: "Layup Plan",
        teeClub: p.tee.name, teeClubShort: p.tee.name,
        layupClub: p.layup.name,
        leave: r(p.leaveActual), leavePlays: r(p.leavePlays),
        steps: [
          { label: "Tee", text: p.tee.name + " (~" + p.tee.full + " yds)", club: p.tee.name },
          { label: "Layup", text: p.layup.name + " (~" + p.layup.full + " yds) → " + fmtLeave(p.leaveActual, p.leavePlays, cond) + " (In Window)", club: p.layup.name },
          { label: "Approach", text: ap.text }
        ],
        math: "Tee: " + p.tee.name + " (~" + p.tee.full + ") → Layup: " + p.layup.name + " (~" + p.layup.full + ") → " +
          fmtLeave(p.leaveActual, p.leavePlays, cond) + " (In Window) → Approach: " + ap.text,
        alternate: altPair ? "Alternate: " + altPair.tee.name + " (~" + altPair.tee.full + ") → " + altPair.layup.name + " (~" + altPair.layup.full + ") → " +
          fmtLeave(altPair.leaveActual, altPair.leavePlays, cond) : null,
        approach: ap.text
      };
    } else {
      // No pair lands in the window: hit the two longest, then see what's left.
      var t2 = longest, l2 = second;
      var leftPlays = plays - (t2 ? t2.full : 0) - (l2 ? l2.full : 0);
      var leftActual = yards - ((t2 ? t2.full : 0) + (l2 ? l2.full : 0)) / ci.factor;
      if (leftPlays <= 0 || leftPlays < min) {
        // Short par 5: one tee shot may already leave the window, or reach the green.
        var one = clubs.map(function (c) { return { club: c, leavePlays: plays - c.full, leaveActual: yards - c.full / ci.factor }; })
          .filter(function (x) { return x.leavePlays >= min && x.leavePlays <= max; });
        one.sort(function (a, b) { return Math.abs(a.leavePlays - sweet) - Math.abs(b.leavePlays - sweet); });
        if (one.length) {
          var o = one[0];
          var apO = approachText(clubs, o.leaveActual, o.leavePlays, cond);
          result = {
            status: "In Window", teeClub: o.club.name, teeClubShort: o.club.name, leave: r(o.leaveActual), leavePlays: r(o.leavePlays),
            steps: [
              { label: "Tee", text: o.club.name + " (~" + o.club.full + " yds)", club: o.club.name },
              { label: "Leaves", text: fmtLeave(o.leaveActual, o.leavePlays, cond) + " (In Window)" },
              { label: "Approach", text: apO.text }
            ],
            math: "Short par 5 · Tee: " + o.club.name + " (~" + o.club.full + ") → " + fmtLeave(o.leaveActual, o.leavePlays, cond) + " (In Window) → Approach: " + apO.text,
            alternate: null, approach: apO.text
          };
        }
      }
      if (!result) {
        var apR = approachText(clubs, Math.max(leftActual, 0), Math.max(leftPlays, 0), cond);
        var longestClub = longest ? longest.full : 0;
        var stR = leftPlays <= 15 ? "Reachable"
          : leftPlays <= max ? "Close"
          : leftPlays <= longestClub + 15 ? "Full Approach"
          : "Layup";
        result = {
          status: stR,
          teeClub: t2 ? t2.name : "—", teeClubShort: t2 ? t2.name : "—",
          layupClub: l2 ? l2.name : null,
          leave: r(Math.max(leftActual, 0)), leavePlays: r(Math.max(leftPlays, 0)),
          steps: [
            { label: "Tee", text: t2 ? t2.name + " (~" + t2.full + " yds)" : "—", club: t2 && t2.name },
            { label: "2nd shot", text: l2 ? l2.name + " (~" + l2.full + " yds) → " + fmtLeave(Math.max(leftActual, 0), Math.max(leftPlays, 0), cond) : "—", club: l2 && l2.name },
            { label: "3rd shot", text: leftPlays <= 15 ? "On or around the green"
              : leftPlays > longestClub + 15 ? "Advance with " + longest.name + " (~" + longest.full + " yds) → about " + r(Math.max(leftActual - longest.full / ci.factor, 0)) + " yds left"
              : apR.text }
          ],
          math: "Tee: " + (t2 ? t2.name + " (~" + t2.full + ")" : "—") + " → 2nd: " + (l2 ? l2.name + " (~" + l2.full + ")" : "—") + " → " +
            fmtLeave(Math.max(leftActual, 0), Math.max(leftPlays, 0), cond) + (leftPlays <= 15 ? "" : leftPlays > longestClub + 15 ? " → advance with " + longest.name + " (~" + longest.full + ")" : " → " + apR.text),
          alternate: null, approach: apR.text
        };
      }
    }

    result.reachableIn2 = !!reachable;
    if (reachable) {
      var afterDrive = plays - longest.full;
      var goClub = closestFull(clubs, afterDrive);
      result.aggressive = "Aggressive 2-shot line: " + longest.name + " (~" + longest.full + ") + " +
        (goClub ? goClub.name + " (~" + goClub.full + ")" : second.name) + " can reach (~" + (longest.full + second.full) +
        " yds combined). High-percentage plan stays the 3-shot layup.";
    } else {
      result.aggressive = null;
    }
    return result;
  }

  /**
   * planHole(yards, par, bag, condition)
   */
  function planHole(yards, par, bag, condition) {
    yards = num(yards, 0);
    par = num(par, 4);
    condition = CONDITIONS[condition] ? condition : "calm";
    var clubs = activeClubs(bag || {});
    var base = { yards: yards, par: par, condition: condition, conditionLabel: conditionInfo(condition).label };
    if (!clubs.length) {
      return Object.assign(base, {
        status: "Set Clubs", teeClub: "—", teeClubShort: "—", leave: null, leavePlays: null,
        steps: [{ label: "Setup", text: "Add at least one club in My Clubs." }],
        math: "No clubs in bag.", alternate: null, aggressive: null
      });
    }
    if (!yards) {
      return Object.assign(base, {
        status: "No Yardage", teeClub: "—", teeClubShort: "—", leave: null,
        steps: [{ label: "Yardage", text: "No yardage saved for this hole and tee." }],
        math: "No yardage.", alternate: null, aggressive: null
      });
    }
    var plan;
    if (par <= 3) plan = planPar3(yards, clubs, bag, condition);
    else if (par === 4) plan = planPar4(yards, clubs, bag, condition);
    else plan = planPar5(yards, clubs, bag, condition);
    return Object.assign(base, plan);
  }

  var api = {
    CONDITIONS: CONDITIONS,
    activeClubs: activeClubs,
    sweetSpot: sweetSpot,
    closestFull: closestFull,
    closestPunch: closestPunch,
    planHole: planHole
  };
  root.GolfStrategy = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
