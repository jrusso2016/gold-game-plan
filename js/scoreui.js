/* Golf Game Plan — Scorecard UI (Hole View card, All 18 scores, Scorecard tab, history). */
(function () {
  "use strict";
  var SC = window.GolfScorecard;
  var app = null;
  var rounds = SC.loadRounds();
  var history = SC.loadHistory();
  var ui = { clearAsk: false, removeAsk: null, deleteAsk: null, openHistory: {}, msg: "", msgTimer: null };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return app.esc(s); }

  function defaultFirstName() {
    var n = (app.bag().playerName || "").trim();
    n = n.replace(/['’]s\s+bag$/i, "").replace(/\s+bag$/i, "").trim();
    return n || "Me";
  }

  function course() { return app.course(); }
  function tee() { return app.tee(course()); }

  function getRound(create) {
    var c = course();
    var r = rounds[c.id];
    if (!r && create) {
      r = SC.newRound(c.id, tee(), defaultFirstName());
      rounds[c.id] = r;
    }
    return r || null;
  }
  function persist() { SC.saveRounds(rounds); }
  function touch(r) {
    r.updatedAt = new Date().toISOString(); persist();
    if (window.GolfCrew) window.GolfCrew.scoresChanged(r);
  }

  function setScore(pi, h, v) {
    var r = getRound(true);
    var p = r.players[pi]; if (!p) return;
    SC.applyDropdownScore(p, h, v);
    r.tee = tee();
    touch(r);
  }
  function setPutts(pi, h, v) {
    var r = getRound(true);
    var p = r.players[pi]; if (!p) return;
    p.putts[h] = SC.cleanPutts(v);
    touch(r);
  }

  function flash(msg) {
    ui.msg = msg;
    clearTimeout(ui.msgTimer);
    ui.msgTimer = setTimeout(function () {
      ui.msg = "";
      var m = $("scMsg"); if (m) m.textContent = "";
      var t = $("scToast"); if (t) t.hidden = true;
    }, 3500);
    var t = $("scToast");
    if (t) { t.textContent = msg; t.hidden = false; }
  }

  /* ---------------- selects ---------------- */
  function scoreSelect(pi, h, par, value, where, compact, pname) {
    return '<select class="sc-select sc-score-select' + (compact ? " sc-compact" : "") + '" data-sc="score" data-p="' + pi + '" data-h="' + h + '" data-where="' + where + '"' +
      ' aria-label="' + esc(pname) + " score for hole " + (h + 1) + '">' + SC.scoreOptions(par, value, compact) + "</select>";
  }
  function puttsSelect(pi, h, value, where, pname) {
    return '<select class="sc-select sc-putts-select" data-sc="putts" data-p="' + pi + '" data-h="' + h + '" data-where="' + where + '"' +
      ' aria-label="' + esc(pname) + " putts on hole " + (h + 1) + '">' + SC.puttsOptions(value) + "</select>";
  }

  function tagsHtml(p, h, cls) {
    var d = p ? SC.getDetail(p, h) : null;
    var tags = SC.detailTags(d);
    if (!tags.length) return "";
    return '<span class="hd-tags' + (cls ? " " + cls : "") + '" aria-label="Hole details: ' + esc(tags.join(", ")) + '">' +
      tags.map(function (t) { return '<span class="hd-tag">' + esc(t) + "</span>"; }).join("") + "</span>";
  }
  var LOG_ICON = '<svg class="log-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4" y="3" width="16" height="18" rx="2.5" fill="#FFFFFF" stroke="#1254A1" stroke-width="2"/><path d="M8 9.5l1.6 1.6L12.5 8" fill="none" stroke="#0B2545" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M14.5 9.5H17M8 15.5h9" stroke="#1254A1" stroke-width="2" stroke-linecap="round"/></svg>';
  function logBtn(pi, h, p, where, label) {
    var d = p ? SC.getDetail(p, h) : null;
    var has = p && p.scores[h] != null;
    var pname = p ? p.name : "Me";
    var text = label === "full" ? (has ? "Edit Score" : "+ Log Score") : (label === "short" ? (d ? "Edit" : "Log") : "•••");
    return '<button type="button" class="log-btn log-' + where + '" data-sc="log" data-p="' + pi + '" data-h="' + h + '" data-where="' + where + '"' +
      ' aria-haspopup="dialog" aria-label="' + (has ? "Edit score" : "Log score") + " details for " + esc(pname) + " on hole " + (h + 1) + '">' +
      (label === "dots" ? "" : LOG_ICON) + '<span>' + text + "</span></button>";
  }

  /* ---------------- Hole View card ---------------- */
  function renderHoleCard() {
    var host = $("holeScoreCard"); if (!host) return;
    var c = course();
    var h = Math.max(0, Math.min(17, app.prefs().hole | 0));
    var par = c.pars[h];
    var r = getRound(false);
    var players = r ? r.players : [{ name: defaultFirstName(), scores: new Array(18).fill(null), putts: new Array(18).fill(null) }];
    var trackPutts = !!(r && r.trackPutts);
    var rows = players.map(function (p, pi) {
      var s = p.scores[h];
      return '<div class="hs-row' + (players.length > 1 ? " hs-multi" : "") + '">' +
        (players.length > 1 ? '<span class="hs-name">' + esc(p.name) + "</span>" : '<span class="hs-name hs-solo">' + esc(p.name) + "</span>") +
        scoreSelect(pi, h, par, s, "hole", false, p.name) +
        '<span class="hs-badge">' + (s != null ? SC.badgeHtml(s, par, { vs: true }) : '<span class="sc-badge mk-none">—</span>') + "</span>" +
        (trackPutts ? '<label class="hs-putts"><span>Putts</span>' + puttsSelect(pi, h, p.putts[h], "hole", p.name) + "</label>" : "") +
        logBtn(pi, h, r ? p : null, "hole", "full") +
        tagsHtml(r ? p : null, h, "hd-tags-hole") +
      "</div>";
    }).join("");
    var summary;
    if (r && SC.roundHasScores(r)) {
      var t = SC.playerTotals(players[0].scores, c.pars, players[0].putts);
      summary = esc(players[0].name) + " · Thru " + SC.roundThru(r) + " · " + (t.total.played ? t.total.strokes + " (" + SC.fmtVs(t.total.vsPar, t.total.played) + ")" : "—");
      if (players.length > 1) {
        summary = "Thru " + SC.roundThru(r) + " · " + players.map(function (p) {
          var tt = SC.playerTotals(p.scores, c.pars, p.putts);
          return esc(p.name) + " " + (tt.total.played ? tt.total.strokes + " (" + SC.fmtVs(tt.total.vsPar, tt.total.played) + ")" : "—");
        }).join(" · ");
      }
    } else {
      summary = "Par " + par + " · Pick your score from the dropdown";
    }
    host.innerHTML =
      '<div class="hs-head"><h3>Hole ' + (h + 1) + ' Score</h3><button type="button" class="link-btn" data-sc="goto-scorecard">Full Scorecard ›</button></div>' +
      '<div class="hs-rows">' + rows + "</div>" +
      '<div class="hs-summary" id="holeScoreSummary">' + summary + "</div>";
  }

  /* ---------------- All 18 ---------------- */
  function allRowScoreHtml(h) {
    var c = course();
    var par = c.pars[h];
    var r = getRound(false);
    var p0 = r ? r.players[0] : null;
    var s = p0 ? p0.scores[h] : null;
    var others = "";
    if (r && r.players.length > 1) {
      others = '<span class="all-others">' + r.players.slice(1).map(function (p) {
        return esc(p.name.slice(0, 8)) + " " + (p.scores[h] == null ? "—" : p.scores[h]);
      }).join(" · ") + "</span>";
    }
    return '<span class="all-score">' +
      '<span class="all-badge">' + (s != null ? SC.badgeHtml(s, par) : "") + "</span>" +
      scoreSelect(0, h, par, s, "all", true, p0 ? p0.name : "Me") +
      logBtn(0, h, p0, "all", "short") +
      tagsHtml(p0, h, "hd-tags-all") +
      others + "</span>";
  }

  function allSummaryHtml() {
    var c = course();
    var r = getRound(false);
    if (!r || !SC.roundHasScores(r)) {
      return '<div class="all-scores-sum"><span class="muted small">No scores yet for this course. Pick scores from the dropdowns, or open the Scorecard.</span>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-sc="goto-scorecard">Scorecard</button></div>';
    }
    var strips = r.players.map(function (p) {
      var t = SC.playerTotals(p.scores, c.pars, p.putts);
      function cell(label, s) {
        return '<span class="sum-cell"><span class="sum-k">' + label + '</span><span class="sum-v">' + (s.played ? s.strokes : "—") + '</span><span class="sum-vs">' + SC.fmtVs(s.vsPar, s.played) + "</span></span>";
      }
      return '<div class="sum-strip"><span class="sum-name">' + esc(p.name) + "</span>" + cell("Out", t.out) + cell("In", t.inn) + cell("Total", t.total) + "</div>";
    }).join("");
    return '<div class="all-scores-sum"><div class="sum-head"><strong>Scores · Thru ' + SC.roundThru(r) + '</strong><button type="button" class="btn btn-secondary btn-sm" data-sc="goto-scorecard">Scorecard ›</button></div>' + strips + "</div>";
  }

  function decorateAll() {
    var list = $("allList"); if (!list) return;
    var rows = list.querySelectorAll(".all-row[data-hole]");
    rows.forEach(function (row) {
      var h = Number(row.dataset.hole);
      var wrap = document.createElement("div");
      wrap.className = "all-item";
      row.parentNode.insertBefore(wrap, row);
      wrap.appendChild(row);
      var holder = document.createElement("div");
      holder.innerHTML = allRowScoreHtml(h);
      wrap.appendChild(holder.firstChild);
    });
    var foot = $("allFoot");
    if (foot) {
      var old = foot.parentNode.querySelector(".all-scores-sum");
      if (old) old.remove();
      var div = document.createElement("div");
      div.innerHTML = allSummaryHtml();
      foot.parentNode.insertBefore(div.firstChild, foot);
    }
  }

  /* ---------------- Scorecard tab ---------------- */
  function nineHtml(r, c, from, to, label, totalLabel) {
    var yards = c.tees[tee()] || [];
    var holes = [];
    for (var i = from; i < to; i++) holes.push(i);
    var head = '<div class="sn-row sn-head"><span class="sn-hole">Hole</span>' + holes.map(function (i) { return '<span class="sn-h">' + (i + 1) + "</span>"; }).join("") + '<span class="sn-tot">' + totalLabel + "</span></div>";
    // Phone: stacked hole rows (native selects). Desktop: classic columns.
    var stack = holes.map(function (i) {
      var par = c.pars[i];
      var cells = r.players.map(function (p, pi) {
        var s = p.scores[i];
        return '<div class="sn-pcell">' +
          (r.players.length > 1 ? '<span class="sn-pname">' + esc(p.name) + "</span>" : "") +
          '<span class="sn-badge">' + (s != null ? SC.badgeHtml(s, par) : "") + "</span>" +
          scoreSelect(pi, i, par, s, "card", true, p.name) +
          (r.trackPutts ? '<label class="sn-putts"><span>Putts</span>' + puttsSelect(pi, i, p.putts[i], "card", p.name) + "</label>" : "") +
          logBtn(pi, i, p, "card", "short") +
          tagsHtml(p, i, "hd-tags-card") +
        "</div>";
      }).join("");
      return '<div class="sn-hole-row"><div class="sn-hole-info"><span class="sn-hnum">' + (i + 1) + '</span><span class="sn-hmeta">Par ' + par + (yards[i] ? " · " + yards[i] + " yds" : "") + "</span>" +
        (c.names[i] ? '<span class="sn-hname">' + esc(c.names[i]) + "</span>" : "") + "</div>" +
        '<div class="sn-players sn-players-' + r.players.length + '">' + cells + "</div></div>";
    }).join("");
    var totalsStack = '<div class="sn-total-row"><strong>' + totalLabel + "</strong>" + r.players.map(function (p) {
      var t = SC.playerTotals(p.scores, c.pars, p.putts);
      var s = from === 0 ? t.out : t.inn;
      return '<span class="sn-total-p">' + (r.players.length > 1 ? esc(p.name) + " " : "") + "<strong>" + (s.played ? s.strokes : "—") + "</strong> <span>" + SC.fmtVs(s.vsPar, s.played) + "</span>" +
        (r.trackPutts && s.puttsHoles ? ' <span class="muted small">· ' + s.putts + " putts</span>" : "") + "</span>";
    }).join("") + "</div>";

    var parSum = 0, ySum = 0;
    holes.forEach(function (i) { parSum += c.pars[i] || 0; ySum += yards[i] || 0; });
    var wide = '<table class="sc-table"><thead><tr><th class="sc-th-label">' + label + "</th>" + holes.map(function (i) { return "<th>" + (i + 1) + "</th>"; }).join("") + "<th>" + totalLabel + "</th></tr></thead><tbody>" +
      '<tr class="sc-tr-par"><th>Par</th>' + holes.map(function (i) { return "<td>" + c.pars[i] + "</td>"; }).join("") + "<td>" + parSum + "</td></tr>" +
      '<tr class="sc-tr-yds"><th>Yards</th>' + holes.map(function (i) { return "<td>" + (yards[i] || "—") + "</td>"; }).join("") + "<td>" + ySum.toLocaleString("en-US") + "</td></tr>" +
      r.players.map(function (p, pi) {
        var t = SC.playerTotals(p.scores, c.pars, p.putts);
        var s = from === 0 ? t.out : t.inn;
        var row = '<tr class="sc-tr-player"><th>' + esc(p.name) + "</th>" + holes.map(function (i) {
          var sc = p.scores[i];
          return '<td><div class="sc-cell">' + '<span class="sn-badge">' + (sc != null ? SC.badgeHtml(sc, c.pars[i]) : "") + "</span>" + scoreSelect(pi, i, c.pars[i], sc, "cardwide", true, p.name) + logBtn(pi, i, p, "cardwide", "dots") + tagsHtml(p, i, "hd-tags-wide") + "</div></td>";
        }).join("") + '<td class="sc-td-tot">' + (s.played ? s.strokes : "—") + '<small>' + SC.fmtVs(s.vsPar, s.played) + "</small></td></tr>";
        if (r.trackPutts) {
          row += '<tr class="sc-tr-putts"><th>' + esc(p.name) + " putts</th>" + holes.map(function (i) {
            return "<td>" + puttsSelect(pi, i, p.putts[i], "card", p.name) + "</td>";
          }).join("") + "<td>" + (s.puttsHoles ? s.putts : "—") + "</td></tr>";
        }
        return row;
      }).join("") + "</tbody></table>";

    return '<div class="card sc-nine"><h3>' + label + "</h3>" +
      '<div class="sn-stack">' + stack + totalsStack + "</div>" +
      '<div class="sc-wide">' + wide + "</div></div>";
  }

  function summaryHtml(r, c) {
    return '<div class="card sc-summary"><h3>Summary</h3><div class="sc-sum-table">' +
      '<div class="sc-sum-row sc-sum-head"><span>Player</span><span>Out</span><span>In</span><span>Total</span><span>To Par</span>' + (r.trackPutts ? "<span>Putts</span>" : "") + "</div>" +
      r.players.map(function (p) {
        var t = SC.playerTotals(p.scores, c.pars, p.putts);
        return '<div class="sc-sum-row' + (r.trackPutts ? " with-putts" : "") + '"><span class="sc-sum-name">' + esc(p.name) + "</span>" +
          "<span>" + (t.out.played ? t.out.strokes : "—") + "</span><span>" + (t.inn.played ? t.inn.strokes : "—") + "</span>" +
          "<span><strong>" + (t.total.played ? t.total.strokes : "—") + "</strong></span><span>" + SC.fmtVs(t.total.vsPar, t.total.played) + "</span>" +
          (r.trackPutts ? "<span>" + (t.total.puttsHoles ? t.total.putts : "—") + "</span>" : "") + "</div>";
      }).join("") + "</div>" +
      '<p class="muted small">To Par counts only the holes scored so far.</p></div>';
  }

  function playersHtml(r) {
    return '<div class="sc-players"><span class="sc-label">Players</span>' + r.players.map(function (p, pi) {
      var confirming = ui.removeAsk === pi;
      return '<div class="sc-player-row">' +
        '<input type="text" class="sc-player-name" data-sc="name" data-p="' + pi + '" maxlength="24" value="' + esc(p.name) + '" aria-label="Player ' + (pi + 1) + ' name">' +
        (r.players.length > 1 ? (confirming
          ? '<span class="inline-confirm"><button type="button" class="btn btn-primary btn-sm" data-sc="remove-yes" data-p="' + pi + '">Remove</button><button type="button" class="btn btn-outline btn-sm" data-sc="remove-no">Keep</button></span>'
          : '<button type="button" class="icon-btn" data-sc="remove" data-p="' + pi + '" aria-label="Remove ' + esc(p.name) + '">✕</button>') : "") +
      "</div>";
    }).join("") +
    (r.players.length < SC.MAX_PLAYERS ? '<button type="button" class="btn btn-secondary btn-sm" data-sc="add-player">+ Add Player</button>' : '<span class="muted small">Maximum 4 players.</span>') +
    "</div>";
  }

  function historyDetailHtml(h) {
    function nine(from, to, label) {
      return '<div class="hist-nine"><div class="hist-row hist-head"><span>' + label + "</span>" + Array.from({ length: to - from }, function (_, k) { return "<span>" + (from + k + 1) + "</span>"; }).join("") + "</div>" +
        '<div class="hist-row"><span>Par</span>' + h.pars.slice(from, to).map(function (p) { return "<span>" + p + "</span>"; }).join("") + "</div>" +
        h.players.map(function (p) {
          return '<div class="hist-row"><span>' + esc(p.name) + "</span>" + p.scores.slice(from, to).map(function (s, k) {
            var par = h.pars[from + k];
            return "<span>" + (s == null ? "—" : SC.badgeHtml(s, par)) + "</span>";
          }).join("") + "</div>";
        }).join("") + "</div>";
    }
    var stats = h.players.map(function (p) {
      var st = SC.computeRoundStats({ players: [p] }, { pars: h.pars }, 0);
      return st.trackedHoles ? '<div class="hist-stats"><strong>' + esc(p.name) + "</strong> · " + esc(SC.statsLine(st)) + "</div>" : "";
    }).join("");
    return '<div class="hist-detail">' + nine(0, 9, "Out") + nine(9, 18, "In") + stats + "</div>";
  }

  function historyHtml() {
    var items = history.slice().sort(function (a, b) { return String(b.savedAt).localeCompare(String(a.savedAt)); });
    var body = items.length ? items.map(function (h) {
      var open = !!ui.openHistory[h.id];
      var lines = h.players.map(function (p) {
        var t = SC.playerTotals(p.scores, h.pars, p.putts);
        return '<span class="hist-line"><strong>' + esc(p.name) + "</strong> · Out " + (t.out.played ? t.out.strokes : "—") + " · In " + (t.inn.played ? t.inn.strokes : "—") +
          " · Total " + (t.total.played ? t.total.strokes : "—") + " (" + SC.fmtVs(t.total.vsPar, t.total.played) + ")" + (h.trackPutts && t.total.puttsHoles ? " · " + t.total.putts + " putts" : "") + "</span>";
      }).join("");
      var confirming = ui.deleteAsk === h.id;
      return '<div class="hist-item" data-id="' + esc(h.id) + '">' +
        '<button type="button" class="hist-toggle" data-sc="hist-toggle" data-id="' + esc(h.id) + '" aria-expanded="' + open + '">' +
          '<span class="hist-title">' + esc(SC.fmtDate(h.date)) + " · " + esc(h.courseName) + (h.tee ? " · " + esc(h.tee) + " Tees" : "") + "</span>" +
          '<span class="hist-lines">' + lines + "</span>" +
          '<span class="hist-more">' + (open ? "Hide hole-by-hole ▴" : "Show hole-by-hole ▾") + "</span>" +
        "</button>" +
        (open ? historyDetailHtml(h) : "") +
        '<div class="hist-actions">' + (confirming
          ? '<span class="inline-confirm"><span>Delete this saved round?</span><button type="button" class="btn btn-primary btn-sm" data-sc="hist-del-yes" data-id="' + esc(h.id) + '">Delete</button><button type="button" class="btn btn-outline btn-sm" data-sc="hist-del-no">Keep</button></span>'
          : '<button type="button" class="btn btn-outline btn-sm" data-sc="hist-del" data-id="' + esc(h.id) + '">Delete</button>') + "</div>" +
      "</div>";
    }).join("") : '<p class="muted">No saved rounds yet. Tap <strong>Save Round to History</strong> after a round.</p>';
    return '<div class="card" id="scHistory"><h3>Past Rounds</h3>' + body + "</div>";
  }

  function statsHtml(r, c) {
    var any = r.players.some(function (p, pi) { return SC.computeRoundStats(r, c, pi).trackedHoles > 0; });
    var body;
    if (!any) {
      body = '<p class="rs-empty muted small">Tap <strong>Log</strong> on any hole to track fairways, greens, sand, water &amp; OB.</p>';
    } else {
      body = r.players.map(function (p, pi) {
        var st = SC.computeRoundStats(r, c, pi);
        function cell(k, v) { return '<span class="rs-cell"><span class="rs-k">' + k + '</span><span class="rs-v">' + v + "</span></span>"; }
        return '<div class="rs-player"><div class="rs-name">' + esc(p.name) + (st.trackedHoles ? ' <span class="muted small">· ' + st.trackedHoles + (st.trackedHoles === 1 ? " hole" : " holes") + " logged</span>" : ' <span class="muted small">· nothing logged yet</span>') + "</div>" +
          '<div class="rs-grid">' +
            cell("Fairways", st.firHit + "/" + st.firChances) +
            cell("Par 3 Greens", st.gir3Hit + "/" + st.gir3Chances) +
            cell("Misses", "L " + st.left + " · R " + st.right) +
            cell("Sand", st.sand) +
            cell("Water", st.water) +
            cell("OB", st.ob) +
            cell("Penalties", "+" + st.penaltyStrokes) +
          "</div></div>";
      }).join("");
    }
    return '<div class="card sc-stats" id="roundStats"><h3>Round Stats</h3>' + body + "</div>";
  }

  function renderScorecard() {
    var host = $("scorecardView"); if (!host) return;
    var c = course();
    var r = getRound(true);
    if (!r.tee) r.tee = tee();
    var t = tee();
    host.innerHTML =
      '<div class="card sc-head-card">' +
        '<div class="sc-title-row">' + app.logoHtml(c, "sm") + '<div><h2>Scorecard</h2><p class="muted small">' + esc(c.name) + " · " + esc(t) + " Tees · Thru " + SC.roundThru(r) + " of 18</p></div></div>" +
        '<div class="sc-controls">' +
          '<label class="field"><span>Round date</span><input type="date" id="scDate" value="' + esc(r.date) + '"></label>' +
          '<label class="sc-toggle"><input type="checkbox" id="scPuttsToggle"' + (r.trackPutts ? " checked" : "") + '><span>Track putts</span></label>' +
        "</div>" +
        playersHtml(r) +
      "</div>" +
      nineHtml(r, c, 0, 9, "Front 9", "OUT") +
      nineHtml(r, c, 9, 18, "Back 9", "IN") +
      summaryHtml(r, c) +
      statsHtml(r, c) +
      '<div id="crewTools"></div>' +
      '<div class="card"><h3>Legend</h3>' + SC.legendHtml() + "</div>" +
      '<div class="card sc-actions"><h3>Round actions</h3><div class="btn-row">' +
        '<button type="button" class="btn btn-primary" data-sc="save-history">Save Round to History</button>' +
        '<button type="button" class="btn btn-secondary" data-sc="share">Copy / Share Scorecard</button>' +
        (ui.clearAsk
          ? '<span class="inline-confirm"><span>Clear this round\'s scores?</span><button type="button" class="btn btn-primary btn-sm" data-sc="clear-yes">Yes, New Round</button><button type="button" class="btn btn-outline btn-sm" data-sc="clear-no">Cancel</button></span>'
          : '<button type="button" class="btn btn-outline" data-sc="clear">New / Clear Round</button>') +
      "</div>" +
      '<p class="msg" id="scMsg" role="status">' + esc(ui.msg) + "</p>" +
      '<textarea id="scShareText" class="sc-share-text" readonly hidden aria-label="Scorecard text"></textarea>' +
      "</div>" +
      historyHtml();
    persist();
    if (window.GolfCrew) window.GolfCrew.drawTools();
  }

  function refreshAll() {
    if (!app) return;
    var tab = app.prefs().tab;
    if (tab === "hole") app.renderHole();
    else if (tab === "all") app.renderAll();
    else if (tab === "score") renderScorecard();
  }

  /* ---------------- actions ---------------- */
  function currentEntryForShare() {
    var c = course();
    var r = getRound(true);
    return SC.snapshot(r, c, tee(), c.tees[tee()]);
  }

  function share() {
    var text = SC.shareText(currentEntryForShare());
    var done = function (how) { flash(how); var m = $("scMsg"); if (m) m.textContent = how; };
    var fallbackCopy = function () {
      var ok = false;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done("Scorecard copied to clipboard."); }, function () { showText(text); });
        return;
      }
      var ta = $("scShareText");
      if (ta) {
        ta.hidden = false; ta.value = text; ta.select();
        try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      }
      if (ok) done("Scorecard copied to clipboard."); else showText(text);
    };
    if (navigator.share) {
      navigator.share({ title: "Golf Scorecard", text: text }).then(function () { done("Scorecard shared."); }, function () { fallbackCopy(); });
    } else fallbackCopy();
  }
  function showText(text) {
    var ta = $("scShareText");
    if (ta) { ta.hidden = false; ta.value = text; }
    flash("Copy the scorecard text below.");
  }

  function onClick(e) {
    var b = e.target.closest("[data-sc]");
    if (!b || b.tagName === "SELECT" || b.tagName === "INPUT") return;
    var a = b.dataset.sc;
    if (a === "goto-scorecard") { app.setTab("score"); return; }
    if (a === "log") { openModal(Number(b.dataset.p), Number(b.dataset.h), b); return; }
    if (a && a.indexOf("m-") === 0) { onModalClick(a, b); return; }
    var r = getRound(true);
    if (a === "add-player") {
      if (r.players.length < SC.MAX_PLAYERS) { r.players.push(SC.newPlayer("Player " + (r.players.length + 1))); touch(r); renderScorecard(); }
    } else if (a === "remove") { ui.removeAsk = Number(b.dataset.p); renderScorecard(); }
    else if (a === "remove-no") { ui.removeAsk = null; renderScorecard(); }
    else if (a === "remove-yes") {
      var pi = Number(b.dataset.p);
      if (r.players.length > 1) r.players.splice(pi, 1);
      ui.removeAsk = null; touch(r); renderScorecard();
    } else if (a === "save-history") {
      if (!SC.roundHasScores(r)) { flash("Enter at least one score before saving."); var m0 = $("scMsg"); if (m0) m0.textContent = ui.msg; return; }
      var c = course();
      history.push(SC.snapshot(r, c, tee(), c.tees[tee()]));
      SC.saveHistory(history);
      flash("Round saved to Past Rounds.");
      if (window.GolfCrew) window.GolfCrew.roundSaved();
      renderScorecard();
      var m1 = $("scMsg"); if (m1) m1.textContent = "Round saved to Past Rounds.";
    } else if (a === "share") { share(); }
    else if (a === "clear") { ui.clearAsk = true; renderScorecard(); }
    else if (a === "clear-no") { ui.clearAsk = false; renderScorecard(); }
    else if (a === "clear-yes") {
      var keepNames = r.players.map(function (p) { return p.name; });
      var nr = SC.newRound(r.courseId, tee(), keepNames[0]);
      nr.trackPutts = r.trackPutts;
      nr.players = keepNames.map(function (n) { return SC.newPlayer(n); });
      rounds[r.courseId] = nr;
      ui.clearAsk = false; touch(nr);
      flash("New round started. Past rounds and clubs are unchanged.");
      renderScorecard();
      var m2 = $("scMsg"); if (m2) m2.textContent = ui.msg;
    } else if (a === "hist-toggle") { var id = b.dataset.id; ui.openHistory[id] = !ui.openHistory[id]; renderScorecard(); }
    else if (a === "hist-del") { ui.deleteAsk = b.dataset.id; renderScorecard(); }
    else if (a === "hist-del-no") { ui.deleteAsk = null; renderScorecard(); }
    else if (a === "hist-del-yes") {
      if (window.GolfCrew) window.GolfCrew.roundDeleted(ui.deleteAsk);
      history = history.filter(function (h) { return h.id !== ui.deleteAsk; });
      ui.deleteAsk = null; SC.saveHistory(history); renderScorecard();
    }
  }

  function onChange(e) {
    var t = e.target;
    if (!t.dataset) return;
    if (t.dataset.sc === "score") {
      setScore(Number(t.dataset.p), Number(t.dataset.h), t.value);
      var where = t.dataset.where;
      var y = window.scrollY;
      refreshAll();
      window.scrollTo(0, y);
      // restore focus
      var again = document.querySelector('select[data-sc="score"][data-p="' + t.dataset.p + '"][data-h="' + t.dataset.h + '"][data-where="' + where + '"]');
      if (again && again.offsetParent !== null) { try { again.focus({ preventScroll: true }); } catch (err) {} }
      return;
    }
    if (t.dataset.sc === "putts") {
      setPutts(Number(t.dataset.p), Number(t.dataset.h), t.value);
      var y2 = window.scrollY;
      refreshAll();
      window.scrollTo(0, y2);
      return;
    }
    if (t.id === "scDate") { var r = getRound(true); r.date = t.value || SC.todayISO(); touch(r); return; }
    if (t.id === "scPuttsToggle") { var r2 = getRound(true); r2.trackPutts = t.checked; touch(r2); renderScorecard(); return; }
    if (t.dataset.sc === "name") {
      var r3 = getRound(true);
      var p = r3.players[Number(t.dataset.p)];
      if (p) { p.name = t.value.trim().slice(0, 24) || p.name; touch(r3); }
    }
  }

  /* ---------------- Add Score modal (v5) ---------------- */
  var modal = null; // { pi, h, base, putts, teeShot, sand, water, ob, obPenalty, opener }

  function holeYards(c, h) {
    var y = c.tees[tee()] || [];
    return y[h] || null;
  }

  function ensureModalEl() {
    var el = $("scoreModal");
    if (el) return el;
    el = document.createElement("div");
    el.className = "modal-backdrop sm-backdrop";
    el.id = "scoreModal";
    el.hidden = true;
    el.innerHTML = '<div class="modal sm-modal" role="dialog" aria-modal="true" aria-labelledby="smTitle"></div>';
    document.body.appendChild(el);
    el.addEventListener("mousedown", function (e) { if (e.target === el) closeModal(false); });
    el.addEventListener("change", onModalChange);
    return el;
  }

  function openModal(pi, h, opener) {
    var r = getRound(true);
    if (!r.players[pi]) pi = 0;
    var p = r.players[pi];
    SC.ensureDetails(p);
    var d = SC.getDetail(p, h);
    var fin = p.scores[h];
    modal = {
      pi: pi, h: h,
      base: d ? d.baseScore : fin,
      putts: p.putts[h],
      teeShot: d ? d.teeShot : null,
      sand: d ? d.sand : 0,
      water: d ? d.water : 0,
      ob: d ? d.ob : 0,
      obPenalty: d ? d.obPenalty : SC.loadObPref(),
      opener: opener || null,
      hadScore: fin != null
    };
    var el = ensureModalEl();
    el.hidden = false;
    document.body.classList.add("sm-open");
    renderModal();
    var f = el.querySelector("#smBase");
    if (f) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }
  }

  function closeModal(saved) {
    var el = $("scoreModal");
    if (!el || el.hidden) return;
    if (window.GolfCrew) window.GolfCrew.cancelVoice();
    el.hidden = true;
    document.body.classList.remove("sm-open");
    var op = modal && modal.opener;
    var pi = modal ? modal.pi : 0, h = modal ? modal.h : 0, where = op && op.dataset ? op.dataset.where : "";
    modal = null;
    if (saved) refreshAll();
    var target = null;
    if (where) target = document.querySelector('.log-btn[data-where="' + where + '"][data-p="' + pi + '"][data-h="' + h + '"]');
    if (target && target.offsetParent === null) target = null;
    if (!target && op && document.contains(op)) target = op;
    if (target) { try { target.focus({ preventScroll: true }); } catch (e) {} }
  }

  function tickBox(checked) {
    return '<span class="tick-box" aria-hidden="true">' + (checked ? "✓" : "") + "</span>";
  }

  function stepperHtml(kind, n, label) {
    return '<span class="hz-step" role="group" aria-label="' + label + ' count">' +
      '<button type="button" class="step-btn" data-sc="m-step" data-k="' + kind + '" data-d="-1" aria-label="Fewer ' + label + '"' + (n <= 0 ? " disabled" : "") + ">−</button>" +
      '<span class="step-n" aria-live="polite">' + n + "</span>" +
      '<button type="button" class="step-btn" data-sc="m-step" data-k="' + kind + '" data-d="1" aria-label="More ' + label + '"' + (n >= SC.MAX_HAZARD ? " disabled" : "") + ">+</button>" +
    "</span>";
  }

  function hazardRow(kind, n, title, sub) {
    var on = n > 0;
    return '<div class="hz-row' + (on ? " hz-on" : "") + '">' +
      '<button type="button" class="tick hz-tick" role="checkbox" aria-checked="' + on + '" data-sc="m-hz" data-k="' + kind + '">' +
        tickBox(on) + '<span class="tick-text"><span class="tick-label">' + title + '</span><span class="tick-sub">' + sub + "</span></span></button>" +
      (on ? stepperHtml(kind, n, title) : "") +
    "</div>";
  }

  function renderModal() {
    var el = $("scoreModal"); if (!el || !modal) return;
    var c = course();
    var r = getRound(true);
    var p = r.players[modal.pi];
    var h = modal.h;
    var par = Number(c.pars[h]) || 4;
    var yds = holeYards(c, h);
    var isPar3 = par === 3;
    var teeOpts = isPar3 ? [["green", "Green"], ["left", "Left"], ["right", "Right"]] : [["fairway", "Fairway"], ["left", "Left"], ["right", "Right"]];
    var baseOpts = '<option value=""' + (modal.base == null ? " selected" : "") + ">—</option>";
    for (var n = 1; n <= SC.MAX_SCORE; n++) {
      var dd = n - par;
      baseOpts += '<option value="' + n + '"' + (modal.base === n ? " selected" : "") + ">" + n + (dd === 0 ? " (Par)" : dd > 0 ? " (+" + dd + ")" : " (−" + Math.abs(dd) + ")") + "</option>";
    }
    var pen = SC.calcPenaltyStrokes(modal);
    var fin = modal.base == null ? null : modal.base + pen;
    var tooBig = fin != null && fin > SC.MAX_SCORE;
    var parts = [];
    if (modal.water > 0) parts.push("Water (+" + modal.water + ")");
    if (modal.ob > 0) parts.push("OB (+" + modal.ob * modal.obPenalty + ")");
    var summaryText;
    if (modal.base == null) summaryText = "Pick your strokes to see the final score";
    else if (!parts.length) summaryText = "Base " + modal.base + " · No penalties = " + fin;
    else summaryText = "Base " + modal.base + " + " + parts.join(" + ") + " = " + fin;
    var kind = fin != null && !tooBig ? SC.classify(fin, par) : "none";
    var summary =
      '<div class="sm-summary" id="smSummary" aria-live="polite">' +
        '<div class="sm-sum-text"><span class="sm-sum-k">Final score</span><span class="sm-sum-line">' + esc(summaryText) + "</span>" +
        (tooBig ? '<span class="sm-warn">That is over ' + SC.MAX_SCORE + ". Lower the strokes or penalties.</span>" : "") +
        (fin != null && !tooBig ? '<span class="sm-sum-label">' + esc(SC.KIND_LABEL[kind] || "") + (fin - par === 0 ? "" : " (" + (fin - par > 0 ? "+" : "−") + Math.abs(fin - par) + ")") + "</span>" : "") +
        "</div>" +
        '<span class="sm-sum-badge">' + (fin != null && !tooBig ? SC.badgeHtml(fin, par) : '<span class="sc-badge mk-none">—</span>') + "</span>" +
      "</div>";

    var obTitle = modal.obPenalty === 1 ? "OB (+1: penalty only)" : "OB (+2: drop / re-tee)";
    var box = el.querySelector(".sm-modal");
    var scroll = box.querySelector(".sm-body");
    var keepScroll = scroll ? scroll.scrollTop : 0;
    box.innerHTML =
      '<div class="sm-head">' +
        '<h2 id="smTitle">Hole ' + (h + 1) + " · Par " + par + (yds ? " · " + yds + " yds" : "") + " · " + esc(p.name) + "</h2>" +
        '<button type="button" class="icon-btn sm-x" data-sc="m-cancel" aria-label="Close without saving">✕</button>' +
      "</div>" +
      '<div class="sm-body">' +
        '<div class="sm-picks">' +
          '<label class="field sm-field"><span>Strokes (before penalties)</span><select id="smBase" class="sc-select" data-m="base">' + baseOpts + "</select></label>" +
          '<label class="field sm-field sm-putts"><span>Putts (optional)</span><select id="smPutts" class="sc-select" data-m="putts">' + SC.puttsOptions(modal.putts) + "</select></label>" +
        "</div>" +
        voiceHtml() +
        '<fieldset class="sm-group"><legend>Tee Shot' + (isPar3 ? " (Par 3)" : "") + "</legend>" +
          '<div class="tick-row">' + teeOpts.map(function (o) {
            var on = modal.teeShot === o[0];
            return '<button type="button" class="tick tee-tick' + (on ? " tick-on" : "") + '" role="checkbox" aria-checked="' + on + '" data-sc="m-tee" data-v="' + o[0] + '">' + tickBox(on) + '<span class="tick-label">' + o[1] + "</span></button>";
          }).join("") + "</div>" +
        "</fieldset>" +
        '<fieldset class="sm-group"><legend>Hazards &amp; Penalties</legend>' +
          hazardRow("sand", modal.sand, "Sand (Bunker)", "+0 · stat only") +
          hazardRow("water", modal.water, "Water (Penalty Area)", "+1 stroke each") +
          hazardRow("ob", modal.ob, obTitle, "+" + modal.obPenalty + (modal.obPenalty === 1 ? " stroke" : " strokes") + " each") +
          '<div class="ob-rule" role="group" aria-label="OB penalty rule">' +
            '<span class="ob-rule-k">OB rule</span>' +
            '<button type="button" class="ob-opt' + (modal.obPenalty === 2 ? " ob-on" : "") + '" data-sc="m-obrule" data-v="2" aria-pressed="' + (modal.obPenalty === 2) + '">+2 drop / re-tee</button>' +
            '<button type="button" class="ob-opt' + (modal.obPenalty === 1 ? " ob-on" : "") + '" data-sc="m-obrule" data-v="1" aria-pressed="' + (modal.obPenalty === 1) + '">+1 penalty only</button>' +
          "</div>" +
        "</fieldset>" +
      "</div>" +
      '<div class="sm-foot">' + summary +
        '<div class="sm-actions">' +
          '<button type="button" class="btn btn-outline" data-sc="m-clear"' + (modal.hadScore || p.putts[h] != null ? "" : " disabled") + ">Clear Hole</button>" +
          '<button type="button" class="btn btn-secondary" data-sc="m-cancel">Cancel</button>' +
          '<button type="button" class="btn btn-primary" data-sc="m-save"' + (modal.base == null || tooBig ? " disabled" : "") + ">Save Score</button>" +
        "</div>" +
      "</div>";
    var nb = box.querySelector(".sm-body");
    if (nb) nb.scrollTop = keepScroll;
  }

  /* ---------------- say the score ---------------- */
  function voiceHtml() {
    if (!window.GolfCrew || !window.GolfCloud.available()) return "";
    var v = modal.voice || {};
    var label = v.state === "recording" ? "Stop, I'm done" : v.state === "reading" ? "Working it out…" : v.state === "starting" ? "Starting…" : "Say it instead";
    return '<div class="sm-voice"><button type="button" class="btn ' + (v.state === "recording" ? "btn-primary" : "btn-secondary") + ' btn-sm" data-sc="m-voice"' + (v.state === "reading" || v.state === "starting" ? " disabled" : "") + ">" + label + "</button>" +
      '<span class="muted small" role="status">' + esc(v.msg || (v.state === "recording" ? "Listening. Try “five, two putts, tee shot left.”" : "")) + "</span></div>";
  }

  function voiceClick() {
    var mine = modal;
    if (mine.voice && mine.voice.state === "recording") { window.GolfCrew.stopVoice(); return; }
    function show(state, msg) {
      if (modal !== mine) return;
      mine.voice = { state: state, msg: msg || "" };
      renderModal(); refocusModal('[data-sc="m-voice"]');
    }
    show("starting");
    var par = Number(course().pars[mine.h]) || 4;
    window.GolfCrew.startVoice(mine.h + 1, par, show).then(function (r) {
      if (modal !== mine) return;
      if (!r.transcript) { show("", "Didn't catch that. Try again, or use the dropdowns."); return; }
      if (r.hole && r.hole !== mine.h + 1) { show("", "Heard “" + r.transcript + "”. That sounds like hole " + r.hole + ", and this is hole " + (mine.h + 1) + ", so nothing was filled in."); return; }
      var teeOk = par === 3 ? ["green", "left", "right"] : ["fairway", "left", "right"];
      if (r.baseScore != null) mine.base = SC.cleanScore(r.baseScore);
      if (r.putts != null) mine.putts = SC.cleanPutts(r.putts);
      if (teeOk.indexOf(r.teeShot) >= 0) mine.teeShot = r.teeShot;
      ["sand", "water", "ob"].forEach(function (k) { if (r[k] != null) mine[k] = Math.max(0, Math.min(SC.MAX_HAZARD, r[k])); });
      show("", "Heard “" + r.transcript + "”. Check it, then save.");
    }).catch(function (err) { show("", err.cancelled ? "" : err.message); });
  }

  function refocusModal(sel) {
    var el = $("scoreModal"); if (!el) return;
    var t = el.querySelector(sel);
    if (t && t.disabled) t = null;
    if (!t) t = el.querySelector(".sm-x");
    if (t) { try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); } }
  }

  function onModalClick(a, b) {
    if (!modal) return;
    if (a === "m-cancel") { closeModal(false); return; }
    if (a === "m-voice") { voiceClick(); return; }
    if (a === "m-tee") {
      var v = b.dataset.v;
      modal.teeShot = modal.teeShot === v ? null : v;
      renderModal(); refocusModal('[data-sc="m-tee"][data-v="' + v + '"]'); return;
    }
    if (a === "m-hz") {
      var k = b.dataset.k;
      modal[k] = modal[k] > 0 ? 0 : 1;
      renderModal(); refocusModal('[data-sc="m-hz"][data-k="' + k + '"]'); return;
    }
    if (a === "m-step") {
      var k2 = b.dataset.k, d = Number(b.dataset.d);
      modal[k2] = Math.max(0, Math.min(SC.MAX_HAZARD, modal[k2] + d));
      renderModal();
      refocusModal('[data-sc="m-step"][data-k="' + k2 + '"][data-d="' + d + '"]');
      return;
    }
    if (a === "m-obrule") {
      modal.obPenalty = Number(b.dataset.v) === 1 ? 1 : 2;
      SC.saveObPref(modal.obPenalty);
      renderModal(); refocusModal('[data-sc="m-obrule"][data-v="' + modal.obPenalty + '"]'); return;
    }
    if (a === "m-clear") {
      var r = getRound(true);
      SC.clearHole(r.players[modal.pi], modal.h);
      touch(r);
      closeModal(true);
      return;
    }
    if (a === "m-save") {
      if (modal.base == null) return;
      var r2 = getRound(true);
      var res = SC.applyModalScore(r2.players[modal.pi], modal.h, Object.assign({}, modal, { baseScore: modal.base }));
      if (res == null) return;
      r2.tee = tee();
      touch(r2);
      closeModal(true);
      return;
    }
  }

  function onModalChange(e) {
    if (!modal) return;
    var t = e.target;
    if (!t.dataset) return;
    if (t.dataset.m === "base") { modal.base = SC.cleanScore(t.value); renderModal(); refocusModal("#smBase"); }
    else if (t.dataset.m === "putts") { modal.putts = SC.cleanPutts(t.value); }
  }

  document.addEventListener("keydown", function (e) {
    var el = $("scoreModal");
    if (!el || el.hidden || !modal) return;
    if (e.key === "Escape") { e.preventDefault(); closeModal(false); return; }
    if (e.key === "Tab") {
      var f = Array.prototype.filter.call(el.querySelectorAll("button:not([disabled]), select:not([disabled]), input:not([disabled])"), function (x) { return x.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !el.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !el.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  });

  function reload() {
    rounds = SC.loadRounds();
    history = SC.loadHistory();
  }

  function exportData() { return { rounds: rounds, history: history }; }

  function importData(data) {
    if (!data || typeof data !== "object") return false;
    if (data.rounds && typeof data.rounds === "object") {
      rounds = {};
      Object.keys(data.rounds).forEach(function (k) { var r = SC.sanitizeRound(data.rounds[k], k); if (r) rounds[k] = r; });
      persist();
    }
    if (Array.isArray(data.history)) {
      history = data.history.map(SC.sanitizeHistoryEntry).filter(Boolean);
      SC.saveHistory(history);
    }
    return true;
  }

  function attach(a) {
    app = a;
    document.addEventListener("click", onClick);
    document.addEventListener("change", onChange);
    // name edits live while typing
    document.addEventListener("input", function (e) {
      if (e.target && e.target.dataset && e.target.dataset.sc === "name") onChange(e);
    });
  }

  window.GolfScoreUI = {
    attach: attach,
    renderHoleCard: renderHoleCard,
    decorateAll: decorateAll,
    renderScorecard: renderScorecard,
    reload: reload,
    currentRound: function () { return getRound(false); },
    exportData: exportData,
    importData: importData,
    onTeeChange: function () {
      var r = getRound(false);
      if (r) { r.tee = tee(); persist(); }
    }
  };
})();
