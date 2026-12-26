/* Golf Game Plan — UI controller. */
(function () {
  "use strict";

  var C = window.GolfCourses;
  var S = window.GolfStrategy;
  var DB = window.GolfStorage;

  // Course logos. White marks sit on a navy badge ("dark"); dark marks sit in a white pill ("light").
  var LOGOS = {
    "stone-creek": { src: "assets/logos/stone-creek.png", theme: "dark", alt: "Stone Creek logo" },
    "francis-lake": { src: "assets/logos/francis-lake.png", theme: "dark", alt: "Francis Lake Golf Club logo" },
    "kinderlou-forest": { src: "assets/logos/kinderlou.png", theme: "dark", alt: "Kinderlou Forest logo" },
    "circlestone-adel": { src: "assets/logos/circlestone.png", theme: "light", alt: "Circlestone Country Club logo" },
    "quitman-cc": { src: "assets/logos/quitman.png", theme: "light", alt: "Quitman Country Club logo" },
    "moody-quiet-pines": { svg: true, theme: "dark", alt: "Quiet Pines placeholder monogram (not an official logo)" },
    "rocky-bayou": { src: "assets/logos/rocky-bayou.png", theme: "light", alt: "Rocky Bayou Country Club logo" },
    "shalimar-pointe": { src: "assets/logos/shalimar-pointe.png", theme: "light", alt: "Shalimar Pointe Golf Club logo" },
    "blackwater-crestview": { src: "assets/logos/blackwater.png", theme: "light", alt: "Blackwater Golf Club logo" },
    "gator-lakes": { src: "assets/logos/gator-lakes.png", theme: "light", alt: "Gator Lakes Golf Course logo" },
    "jefferson-cc": { src: "assets/logos/jefferson-cc.png", theme: "light", alt: "Jefferson Country Club logo" }
  };
  var INLINE_LOGOS = window.GGP_INLINE_LOGOS || null; // set by offline-single-file.html

  var QP_SVG = '<svg viewBox="0 0 64 64" role="img" aria-label="Quiet Pines placeholder monogram" class="qp-svg">' +
    '<path d="M32 6 L44 24 H38 L48 38 H16 L26 24 H20 Z" fill="#EBF2FA"/>' +
    '<rect x="30.5" y="36" width="3" height="12" fill="#EBF2FA"/>' +
    '<path d="M35 9 L50 13 L35 18 Z" fill="#9FC0E6"/>' +
    '<text x="32" y="60" text-anchor="middle" font-family="-apple-system, Helvetica, Arial, sans-serif" font-size="13" font-weight="800" fill="#FFFFFF" letter-spacing="1">QP</text>' +
    '</svg>';

  var bag = DB.loadBag();
  var prefs = DB.loadPrefs();
  var overrides = DB.loadOverrides();
  var custom = DB.loadCustom();
  var notes = DB.loadNotes();

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------------- course model ---------------- */

  function builtinById(id) {
    return C.DEFAULT_COURSES.filter(function (c) { return c.id === id; })[0] || null;
  }

  function allCourses() {
    var list = C.DEFAULT_COURSES.map(function (base) {
      var c = clone(base);
      c.builtin = true;
      var o = overrides[c.id];
      if (o) {
        if (Array.isArray(o.pars)) c.pars = o.pars.slice();
        if (Array.isArray(o.names)) c.names = o.names.slice();
        if (o.tees) c.tees = clone(o.tees);
        c.edited = true;
      }
      return c;
    });
    custom.forEach(function (cc) {
      var c = clone(cc);
      c.builtin = false;
      c.custom = true;
      list.push(c);
    });
    return list;
  }

  function currentCourse() {
    var list = allCourses();
    var c = list.filter(function (x) { return x.id === prefs.courseId; })[0];
    return c || list[0];
  }

  function teeNames(course) { return Object.keys(course.tees); }

  function currentTee(course) {
    var t = teeNames(course);
    if (t.indexOf(prefs.tee) === -1) return t.indexOf("White") !== -1 ? "White" : t[0];
    return prefs.tee;
  }

  function saveCourse(course) {
    if (course.builtin) {
      overrides[course.id] = { pars: course.pars.slice(), names: course.names.slice(), tees: clone(course.tees) };
      DB.saveOverrides(overrides);
    } else {
      custom = custom.map(function (c) { return c.id === course.id ? course : c; });
      DB.saveCustom(custom);
    }
  }

  function noteKey(courseId, hole) { return courseId + ":" + hole; }

  /* ---------------- logos ---------------- */

  function logoHtml(course, size) {
    var L = LOGOS[course.id];
    var cls = "logo-badge logo-" + size;
    if (!L) {
      var initials = course.name.split(/\s+/).map(function (w) { return w[0]; }).join("").slice(0, 3).toUpperCase();
      return '<span class="' + cls + ' logo-dark logo-initials" aria-hidden="true">' + esc(initials) + "</span>";
    }
    if (L.svg) return '<span class="' + cls + " logo-" + L.theme + '" title="Placeholder monogram — not an official logo">' + QP_SVG + "</span>";
    var src = INLINE_LOGOS && INLINE_LOGOS[course.id] ? INLINE_LOGOS[course.id] : L.src;
    return '<span class="' + cls + " logo-" + L.theme + '"><img src="' + src + '" alt="' + esc(L.alt) + '" decoding="async"></span>';
  }

  /* ---------------- strategy helpers ---------------- */

  function planFor(course, tee, hole) {
    return S.planHole(course.tees[tee][hole], course.pars[hole], bag, prefs.condition);
  }

  function statusClass(st) {
    return "status status-" + String(st || "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  }

  function parBadge(par) {
    var shape = par <= 3 ? "par-3" : par === 4 ? "par-4" : "par-5";
    return '<span class="par-badge ' + shape + '">Par ' + par + "</span>";
  }

  /* ---------------- header / selectors ---------------- */

  /* Course picker grouped by area so 11 courses stay easy to scan. */
  function courseOptionsHtml(list, selectedId) {
    function opt(c) {
      return '<option value="' + esc(c.id) + '"' + (c.id === selectedId ? " selected" : "") + ">" + esc(c.selectorName || c.name) + "</option>";
    }
    var groups = [
      { label: "Valdosta / South GA", items: [] },
      { label: "Monticello / Big Bend, FL", items: [] },
      { label: "Emerald Coast, FL", items: [] },
      { label: "My Courses", items: [] }
    ];
    list.forEach(function (c) {
      if (!c.builtin) groups[3].items.push(c);
      else if (c.region === "Monticello / Big Bend, FL") groups[1].items.push(c);
      else if (c.region === "Emerald Coast, FL") groups[2].items.push(c);
      else groups[0].items.push(c);
    });
    return groups.filter(function (g) { return g.items.length; }).map(function (g) {
      return '<optgroup label="' + esc(g.label) + '">' + g.items.map(opt).join("") + "</optgroup>";
    }).join("");
  }

  function renderSelectors() {
    var list = allCourses();
    var course = currentCourse();
    prefs.courseId = course.id;
    var cs = $("courseSelect");
    cs.innerHTML = courseOptionsHtml(list, course.id);
    var tee = currentTee(course);
    prefs.tee = tee;
    $("teeSelect").innerHTML = teeNames(course).map(function (t) {
      return '<option value="' + esc(t) + '"' + (t === tee ? " selected" : "") + ">" + esc(t) + " Tees</option>";
    }).join("");

    var yards = course.tees[tee];
    var tt = C.teeTotals(yards);
    var pt = C.parTotals(course.pars);
    var info = course.teeInfo && course.teeInfo[tee];
    $("courseBanner").innerHTML =
      logoHtml(course, "lg") +
      '<div class="banner-text">' +
        '<h1>' + esc(course.name) + "</h1>" +
        '<p class="banner-loc">' + esc(course.location || "") + "</p>" +
        (course.tagline ? '<p class="banner-tagline">' + esc(course.tagline) + "</p>" : "") +
        '<p class="banner-tee"><strong>' + esc(tee) + " Tees</strong> · " + tt.total.toLocaleString() + " yds · Par " + pt.total +
          (info ? " · Rating " + esc(info.rating) + " / Slope " + esc(info.slope) : "") + "</p>" +
        '<p class="banner-splits">Out ' + tt.out.toLocaleString() + " · In " + tt.inn.toLocaleString() + " · Par " + pt.out + "/" + pt.inn + "</p>" +
        (course.sourceNote ? '<p class="banner-note">' + esc(course.sourceNote) + "</p>" : "") +
      "</div>";
    var who = bag.playerName ? esc(bag.playerName) : "Your bag";
    $("targetLine").innerHTML = "<strong>Target: leave " + bag.targetMin + "–" + bag.targetMax + " yards</strong> for your approach · " + who;
  }

  function renderConditionPills(container) {
    container.innerHTML = Object.keys(S.CONDITIONS).map(function (k) {
      var on = prefs.condition === k;
      return '<button type="button" class="pill' + (on ? " pill-on" : "") + '" data-cond="' + k + '" aria-pressed="' + on + '">' +
        esc(S.CONDITIONS[k].label) + "</button>";
    }).join("");
  }

  /* ---------------- Hole View ---------------- */

  function renderHole() {
    var course = currentCourse();
    var tee = currentTee(course);
    var h = Math.max(0, Math.min(17, prefs.hole | 0));
    prefs.hole = h;
    var par = course.pars[h];
    var yards = course.tees[tee][h];
    var name = course.names[h] || "";
    var plan = planFor(course, tee, h);
    var hcp = course.hcp && course.hcp[h] ? course.hcp[h] : null;

    renderConditionPills($("condPills"));

    var steps = (plan.steps || []).map(function (s, i) {
      return '<li><span class="step-num">' + (i + 1) + '</span><div><span class="step-label">' + esc(s.label) + '</span><span class="step-text">' + esc(s.text) + "</span></div></li>";
    }).join("");

    var note = notes[noteKey(course.id, h)] || "";

    $("holeCard").innerHTML =
      '<div class="hole-top">' +
        '<div class="hole-id"><span class="hole-kicker">Hole</span><span class="hole-num">' + (h + 1) + "</span></div>" +
        '<div class="hole-meta">' + parBadge(par) + '<span class="yards-big">' + yards + ' <small>yds</small></span>' +
          (hcp ? '<span class="hcp">HCP ' + hcp + "</span>" : "") + "</div>" +
      "</div>" +
      (name ? '<div class="hole-name">' + esc(name) + "</div>" : "") +
      '<div class="hole-course">' + esc(course.name) + " · " + esc(tee) + " Tees" + (prefs.condition !== "calm" ? " · " + esc(S.CONDITIONS[prefs.condition].label) : "") + "</div>" +
      '<div class="plan-box">' +
        '<div class="plan-head"><span class="plan-title">Game Plan</span><span class="' + statusClass(plan.status) + '">' + esc(plan.status) + "</span>" +
          (plan.reachableIn2 ? '<span class="status status-reachable-in-2">Reachable in 2</span>' : "") + "</div>" +
        '<ol class="steps">' + steps + "</ol>" +
        '<p class="math">' + esc(plan.math) + "</p>" +
        (plan.alternate ? '<p class="alt"><strong>Alternate:</strong> ' + esc(plan.alternate.replace(/^Alternate:\s*|^Safe alternate:\s*/, "")) + "</p>" : "") +
        (plan.aggressive ? '<p class="alt alt-aggr"><strong>Optional:</strong> ' + esc(plan.aggressive.replace(/^Aggressive 2-shot line:\s*|^Aggressive option:\s*/, function (m) { return m; })) + "</p>" : "") +
      "</div>" +
      '<label class="note-label" for="holeNote">My note for this hole <span class="saved-hint" id="noteSaved"></span></label>' +
      '<textarea id="holeNote" class="hole-note" rows="2" placeholder="e.g., Favor left side off the tee">' + esc(note) + "</textarea>";

    $("holeNote").addEventListener("input", function (e) {
      var v = e.target.value;
      var k = noteKey(course.id, h);
      if (v.trim()) notes[k] = v; else delete notes[k];
      DB.saveNotes(notes);
      var hint = $("noteSaved");
      if (hint) { hint.textContent = "Saved"; clearTimeout(hint._t); hint._t = setTimeout(function () { hint.textContent = ""; }, 1200); }
    });

    $("prevHole").disabled = h === 0;
    $("nextHole").disabled = h === 17;
    $("jumpBar").innerHTML = course.pars.map(function (p, i) {
      return '<button type="button" class="jump' + (i === h ? " jump-on" : "") + '" data-hole="' + i + '" aria-label="Hole ' + (i + 1) + '">' + (i + 1) + "</button>";
    }).join("");
    if (course.courseNote) { $("courseNote").hidden = false; $("courseNote").textContent = course.courseNote; }
    else $("courseNote").hidden = true;
    if (window.GolfScoreUI) window.GolfScoreUI.renderHoleCard();
  }

  /* ---------------- All 18 ---------------- */

  function renderAll() {
    var course = currentCourse();
    var tee = currentTee(course);
    var yards = course.tees[tee];
    var rows = "";
    var foot = function (label, from, to) {
      var y = 0, p = 0;
      for (var i = from; i < to; i++) { y += yards[i] || 0; p += course.pars[i] || 0; }
      return '<div class="all-foot-row"><span>' + label + "</span><span>Par " + p + "</span><span>" + y.toLocaleString() + " yds</span></div>";
    };
    for (var h = 0; h < 18; h++) {
      if (h === 9) rows += '<div class="nine-sep">Back Nine</div>';
      if (h === 0) rows += '<div class="nine-sep">Front Nine</div>';
      var plan = planFor(course, tee, h);
      var par = course.pars[h];
      var leave = plan.leave == null ? "—" : (par <= 3 || plan.leave === 0 ? "At pin" : "~" + plan.leave);
      var nm = course.names[h] ? '<span class="all-name">' + esc(course.names[h]) + "</span>" : "";
      var noteDot = notes[noteKey(course.id, h)] ? '<span class="note-dot" title="Has note">✎</span>' : "";
      rows += '<button type="button" class="all-row" data-hole="' + h + '">' +
        '<span class="all-hole">' + (h + 1) + "</span>" +
        '<span class="all-main"><span class="all-line1">' + parBadge(par) + '<span class="all-yards">' + yards[h] + " yds</span>" + noteDot + "</span>" + nm +
          '<span class="all-line2">Tee: <strong>' + esc(plan.teeClubShort || plan.teeClub) + "</strong> · Leave: <strong>" + leave + "</strong></span></span>" +
        '<span class="' + statusClass(plan.status) + '">' + esc(plan.status) + "</span>" +
      "</button>";
    }
    $("allList").innerHTML = rows;
    $("allTitle").textContent = course.name + " · " + tee + " Tees";
    $("allFoot").innerHTML = foot("Out", 0, 9) + foot("In", 9, 18) + foot("Total", 0, 18);
    renderConditionPills($("condPillsAll"));
    if (window.GolfScoreUI) window.GolfScoreUI.decorateAll();
  }

  /* ---------------- My Clubs ---------------- */

  function clubById(id) { return bag.clubs.filter(function (c) { return c.id === id; })[0] || null; }

  function punchOf(c) {
    if (!c) return null;
    return c.punch !== null && c.punch !== undefined && c.punch !== "" ? Number(c.punch) : Math.max(0, Number(c.full) - Number(bag.punchGap));
  }

  function autoGap() {
    var pc = clubById(bag.punchClubId);
    if (pc && pc.punch !== null && pc.punch !== undefined) return Math.max(0, Number(pc.full) - Number(pc.punch));
    return null;
  }

  function clubOptions(selected) {
    return bag.clubs.map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (c.id === selected ? " selected" : "") + ">" + esc(c.name) + " (~" + c.full + ")</option>";
    }).join("");
  }

  function renderClubs() {
    var sc = clubById(bag.strikingClubId);
    var pc = clubById(bag.punchClubId);
    var ag = autoGap();
    var punchFull = pc ? pc.full : null;
    var punchPunch = pc ? punchOf(pc) : null;

    var html =
      '<div class="card">' +
        '<h2>My Clubs</h2>' +
        '<p class="muted">Starter defaults — edit to match your swing. Saved on this device only.</p>' +
        '<label class="field"><span>Player name (optional)</span><input type="text" id="playerName" maxlength="40" placeholder="e.g., John\'s Bag" value="' + esc(bag.playerName) + '"></label>' +
      "</div>" +

      '<div class="card core-card">' +
        '<h3><span class="core-num">1</span> Target striking distance club</h3>' +
        '<p class="muted">The club you most want in your hand for the approach. It sets your target window.</p>' +
        '<label class="field"><span>Striking club</span><select id="strikingClub">' + clubOptions(bag.strikingClubId) + "</select></label>" +
        '<div class="two-col">' +
          '<label class="field"><span>Window min (yds)</span><input type="number" inputmode="numeric" id="targetMin" min="20" max="300" value="' + bag.targetMin + '"></label>' +
          '<label class="field"><span>Window max (yds)</span><input type="number" inputmode="numeric" id="targetMax" min="20" max="320" value="' + bag.targetMax + '"></label>' +
        "</div>" +
        '<p class="calc-line">Target approach window: <strong>' + bag.targetMin + "–" + bag.targetMax + " yds</strong>" + (sc ? " · sweet spot " + esc(sc.name) + " ~" + sc.full + " yds" : "") + "</p>" +
      "</div>" +

      '<div class="card core-card">' +
        '<h3><span class="core-num">2</span> 100-yard punch shot club</h3>' +
        '<p class="muted">The club you punch about 100 yards when you need to keep it low.</p>' +
        '<label class="field"><span>Punch club</span><select id="punchClub">' + clubOptions(bag.punchClubId) + "</select></label>" +
        '<div class="two-col">' +
          '<div class="stat"><span class="stat-k">Full carry</span><span class="stat-v">' + (punchFull == null ? "—" : punchFull) + "</span></div>" +
          '<div class="stat"><span class="stat-k">Punch carry</span><span class="stat-v">' + (punchPunch == null ? "—" : punchPunch) + "</span></div>" +
        "</div>" +
        '<p class="calc-line">Full-vs-punch gap: <strong>' + (punchFull == null ? "—" : punchFull + " − " + punchPunch + " = " + (punchFull - punchPunch) + " yds") + "</strong>" +
          (bag.punchGapManual ? " · manual gap " + bag.punchGap + " yds" : " · applied gap " + bag.punchGap + " yds") + "</p>" +
        '<div class="two-col gap-row">' +
          '<label class="field"><span>Punch gap used for other clubs (yds)</span><input type="number" inputmode="numeric" id="punchGap" min="0" max="80" value="' + bag.punchGap + '"></label>' +
          '<button type="button" class="btn btn-secondary" id="autoGapBtn"' + (ag == null ? " disabled" : "") + ">Use auto gap</button>" +
        "</div>" +
        '<p class="muted small">Clubs without their own punch yardage use: punch = full − ' + bag.punchGap + " yds.</p>" +
      "</div>" +

      '<div class="card">' +
        '<h3>Full bag</h3>' +
        '<div class="bag-head"><span>Club</span><span>In Bag</span><span>Full</span><span>Punch</span><span></span></div>' +
        '<div id="bagRows">' + bag.clubs.map(function (c, i) {
          var computed = Math.max(0, Number(c.full) - Number(bag.punchGap));
          var hasCustom = c.punch !== null && c.punch !== undefined;
          return '<div class="bag-row' + (c.inBag === false ? " bag-out" : "") + '" data-id="' + esc(c.id) + '">' +
            '<span class="bag-name"><input type="text" class="club-name" data-i="' + i + '" value="' + esc(c.name) + '" aria-label="Club name">' +
              (c.rangeNote ? '<small class="range">' + esc(c.rangeNote) + "</small>" : "") + "</span>" +
            '<span class="bag-in"><input type="checkbox" class="club-in" data-i="' + i + '"' + (c.inBag !== false ? " checked" : "") + ' aria-label="' + esc(c.name) + ' in bag"></span>' +
            '<span><input type="number" inputmode="numeric" class="club-full" data-i="' + i + '" value="' + c.full + '" aria-label="' + esc(c.name) + ' full yards"></span>' +
            '<span><input type="number" inputmode="numeric" class="club-punch" data-i="' + i + '" value="' + (hasCustom ? c.punch : "") + '" placeholder="' + computed + '" aria-label="' + esc(c.name) + ' punch yards"></span>' +
            '<button type="button" class="icon-btn club-del" data-i="' + i + '" aria-label="Delete ' + esc(c.name) + '">✕</button>' +
          "</div>";
        }).join("") + "</div>" +
        '<div class="add-club">' +
          '<input type="text" id="newClubName" placeholder="Club name (e.g., 4H)" aria-label="New club name">' +
          '<input type="number" inputmode="numeric" id="newClubFull" placeholder="Full yds" aria-label="New club full yards">' +
          '<button type="button" class="btn btn-primary" id="addClubBtn">Add Club</button>' +
        "</div>" +
        '<p class="muted small">Punch column: leave blank to use the computed value (shown as the placeholder).</p>' +
      "</div>" +

      '<details class="card wizard">' +
        "<summary>Quick Wizard — estimate my bag fast</summary>" +
        '<p class="muted">Enter your Driver and 7-iron full distances. Other clubs scale between them.</p>' +
        '<div class="two-col">' +
          '<label class="field"><span>Driver full (yds)</span><input type="number" inputmode="numeric" id="wizDriver" value="' + (clubById("driver") ? clubById("driver").full : 230) + '"></label>' +
          '<label class="field"><span>7i full (yds)</span><input type="number" inputmode="numeric" id="wiz7i" value="' + (clubById("7i") ? clubById("7i").full : 150) + '"></label>' +
        "</div>" +
        '<label class="field"><span>Striking club</span><select id="wizStrike">' + clubOptions(bag.strikingClubId) + "</select></label>" +
        '<label class="field"><span>100-yard punch club</span><select id="wizPunch">' + clubOptions(bag.punchClubId) + "</select></label>" +
        '<button type="button" class="btn btn-primary btn-block" id="wizApply">Apply Wizard</button>' +
      "</details>" +

      '<div class="card">' +
        '<h3>Bag backup</h3>' +
        '<div class="btn-row">' +
          '<button type="button" class="btn btn-secondary" id="exportBag">Export Bag JSON</button>' +
          '<label class="btn btn-secondary file-btn">Import Bag JSON<input type="file" id="importBag" accept=".json,application/json" hidden></label>' +
          '<button type="button" class="btn btn-outline" id="resetBag">Reset to Defaults</button>' +
        "</div>" +
        '<p class="msg" id="bagMsg" role="status"></p>' +
      "</div>";
    $("clubsView").innerHTML = html;
    wireClubs();
  }

  function persistBag() { DB.saveBag(bag); }

  function wireClubs() {
    $("playerName").addEventListener("input", function (e) { bag.playerName = e.target.value; persistBag(); renderSelectors(); });
    $("strikingClub").addEventListener("change", function (e) {
      bag.strikingClubId = e.target.value;
      var c = clubById(bag.strikingClubId);
      if (c) { bag.targetMin = Math.max(20, Math.round(c.full - 10)); bag.targetMax = Math.round(c.full + 20); }
      persistBag(); renderClubs(); renderSelectors();
    });
    $("targetMin").addEventListener("change", function (e) {
      var v = Number(e.target.value); if (isFinite(v) && v > 0) bag.targetMin = Math.round(v);
      if (bag.targetMax < bag.targetMin) bag.targetMax = bag.targetMin;
      persistBag(); renderClubs(); renderSelectors();
    });
    $("targetMax").addEventListener("change", function (e) {
      var v = Number(e.target.value); if (isFinite(v) && v > 0) bag.targetMax = Math.round(v);
      if (bag.targetMax < bag.targetMin) bag.targetMin = bag.targetMax;
      persistBag(); renderClubs(); renderSelectors();
    });
    $("punchClub").addEventListener("change", function (e) {
      bag.punchClubId = e.target.value;
      var ag = autoGap();
      if (ag != null && !bag.punchGapManual) bag.punchGap = ag;
      persistBag(); renderClubs();
    });
    $("punchGap").addEventListener("change", function (e) {
      var v = Number(e.target.value);
      if (isFinite(v) && v >= 0) { bag.punchGap = Math.round(v); bag.punchGapManual = true; }
      persistBag(); renderClubs();
    });
    $("autoGapBtn").addEventListener("click", function () {
      var ag = autoGap();
      if (ag != null) { bag.punchGap = ag; bag.punchGapManual = false; persistBag(); renderClubs(); }
    });

    var rows = $("bagRows");
    rows.addEventListener("change", function (e) {
      var t = e.target, i = Number(t.getAttribute("data-i"));
      var c = bag.clubs[i]; if (!c) return;
      if (t.classList.contains("club-name")) { if (t.value.trim()) c.name = t.value.trim(); }
      else if (t.classList.contains("club-in")) c.inBag = t.checked;
      else if (t.classList.contains("club-full")) { var f = Number(t.value); if (isFinite(f) && f >= 0) c.full = Math.round(f); }
      else if (t.classList.contains("club-punch")) {
        if (t.value === "") c.punch = null;
        else { var p = Number(t.value); c.punch = isFinite(p) && p >= 0 ? Math.round(p) : null; }
        if (c.id === bag.punchClubId && !bag.punchGapManual) { var ag = autoGap(); if (ag != null) bag.punchGap = ag; }
      }
      persistBag(); renderClubs(); renderSelectors();
    });
    rows.addEventListener("click", function (e) {
      var b = e.target.closest(".club-del"); if (!b) return;
      var i = Number(b.getAttribute("data-i"));
      var c = bag.clubs[i]; if (!c) return;
      if (bag.clubs.length <= 1) return;
      bag.clubs.splice(i, 1);
      if (bag.strikingClubId === c.id) bag.strikingClubId = bag.clubs[Math.min(i, bag.clubs.length - 1)].id;
      if (bag.punchClubId === c.id) bag.punchClubId = bag.clubs[Math.min(i, bag.clubs.length - 1)].id;
      persistBag(); renderClubs();
    });
    $("addClubBtn").addEventListener("click", function () {
      var name = $("newClubName").value.trim();
      var full = Number($("newClubFull").value);
      if (!name || !isFinite(full) || full <= 0) { $("bagMsg").textContent = "Enter a club name and full yardage to add a club."; return; }
      bag.clubs.push({ id: "custom-" + Date.now().toString(36), name: name, full: Math.round(full), punch: null, inBag: true, rangeNote: "" });
      bag.clubs.sort(function (a, b) { return b.full - a.full; });
      persistBag(); renderClubs();
    });
    $("wizApply").addEventListener("click", function () {
      var D = Number($("wizDriver").value), I = Number($("wiz7i").value);
      if (!isFinite(D) || !isFinite(I) || D <= I) { $("bagMsg").textContent = "Driver distance must be larger than 7-iron distance."; return; }
      var scale = (D - I) / (230 - 150);
      var defaults = {};
      DB.DEFAULT_CLUBS.forEach(function (d) { defaults[d.id] = d; });
      bag.clubs.forEach(function (c) {
        var d = defaults[c.id];
        if (!d) return;
        c.full = Math.round(I + (d.full - 150) * scale);
        if (d.punch !== null) c.punch = Math.round(I + (d.punch - 150) * scale);
        else c.punch = null;
      });
      bag.strikingClubId = $("wizStrike").value;
      var sc = clubById(bag.strikingClubId);
      if (sc) { bag.targetMin = Math.max(20, Math.round(sc.full - 10)); bag.targetMax = Math.round(sc.full + 20); }
      bag.punchClubId = $("wizPunch").value;
      var ag = autoGap();
      bag.punchGap = ag != null ? ag : Math.max(5, Math.round(20 * scale));
      bag.punchGapManual = ag == null;
      bag.setupDone = true;
      persistBag(); renderClubs(); renderSelectors();
      $("bagMsg").textContent = "Wizard applied. Review the bag and adjust any club.";
    });
    $("exportBag").addEventListener("click", function () {
      download("golf-bag-" + (bag.playerName ? C.slugify(bag.playerName) : "my-bag") + ".json", JSON.stringify({ app: "golf-game-plan", type: "bag", bag: bag }, null, 2), "application/json");
    });
    $("importBag").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      readFile(f).then(function (txt) {
        var data = JSON.parse(txt);
        var b = data && data.bag ? data.bag : data;
        if (!b || !Array.isArray(b.clubs)) throw new Error("No bag found in that file.");
        bag = DB.sanitizeBag(b); bag.setupDone = true; persistBag(); renderClubs(); renderSelectors();
        $("bagMsg").textContent = "Bag imported.";
      }).catch(function (err) { $("bagMsg").textContent = "Import failed: " + err.message; });
      e.target.value = "";
    });
    $("resetBag").addEventListener("click", function () {
      if (!window.confirm("Reset clubs and target window to the starter defaults?")) return;
      var name = bag.playerName;
      bag = DB.defaultBag(); bag.playerName = name; bag.setupDone = true;
      persistBag(); renderClubs(); renderSelectors();
      $("bagMsg").textContent = "Starter defaults restored.";
    });
  }

  /* ---------------- Courses ---------------- */

  var editingCourseId = null;

  function renderCourses() {
    var list = allCourses();
    var cards = list.map(function (c) {
      var pt = C.parTotals(c.pars);
      var tees = teeNames(c).map(function (t) { return t + " " + C.teeTotals(c.tees[t]).total.toLocaleString(); }).join(" · ");
      return '<div class="course-card' + (c.id === prefs.courseId ? " course-current" : "") + '">' +
        logoHtml(c, "sm") +
        '<div class="course-card-text">' +
          '<strong class="course-card-name">' + esc(c.name) + "</strong>" +
          '<span class="muted small">' + esc(c.location || "") + "</span>" +
            "<span class=\"muted small\">Par " + pt.total + " · " + esc(tees) + "</span>" +
          (c.edited ? '<span class="edited-tag">Edited</span>' : "") + (c.custom ? '<span class="edited-tag">Custom</span>' : "") +
        "</div>" +
        '<div class="course-card-actions">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-play="' + esc(c.id) + '">Play</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-edit="' + esc(c.id) + '">Edit</button>' +
        "</div>" +
      "</div>";
    }).join("");

    var editor = "";
    if (editingCourseId) {
      var c = list.filter(function (x) { return x.id === editingCourseId; })[0];
      if (c) editor = courseEditorHtml(c);
    }

    $("coursesView").innerHTML =
      '<h2 class="land-h2">Find a course</h2><div id="coursesFinder"></div>' +
      '<div class="card"><h2>Courses</h2><p class="muted">Tap Edit to change any hole\'s par, yardage, or name. Changes save on this device.</p><div class="course-list">' + cards + "</div></div>" +
      editor +
      '<div class="card">' +
        "<h3>Add a course</h3>" +
        '<div class="btn-row">' +
          '<button type="button" class="btn btn-primary" id="addCourseBtn">Add Course Manually</button>' +
        "</div>" +
        '<h3 class="mt">Upload a scorecard</h3>' +
        '<p class="muted small">Upload a <strong>.json</strong> course or full backup, or a <strong>.csv</strong> scorecard with columns <code>hole,par,name,White,Blue,Gold</code> (add or rename tee columns as needed; the name column can be blank).</p>' +
        '<div class="btn-row">' +
          '<label class="btn btn-primary file-btn">Upload JSON or CSV<input type="file" id="uploadFile" accept=".json,.csv,application/json,text/csv" hidden></label>' +
          '<button type="button" class="btn btn-secondary" id="sampleCsv">Download Sample CSV</button>' +
        "</div>" +
        '<div class="csv-guide"><table><thead><tr><th>hole</th><th>par</th><th>name</th><th>White</th><th>Blue</th><th>Gold</th></tr></thead>' +
          "<tbody><tr><td>1</td><td>4</td><td></td><td>330</td><td>350</td><td>290</td></tr><tr><td>2</td><td>5</td><td></td><td>510</td><td>519</td><td>466</td></tr><tr><td>…</td><td>…</td><td>…</td><td>…</td><td>…</td><td>…</td></tr></tbody></table></div>" +
        '<h3 class="mt">Backup</h3>' +
        '<div class="btn-row"><button type="button" class="btn btn-secondary" id="exportBackup">Export Full Backup (JSON)</button></div>' +
        '<p class="msg" id="courseMsg" role="status"></p>' +
      "</div>";
    wireCourses();
    if (window.GolfFinder) window.GolfFinder.mount($("coursesFinder"));
  }

  function courseEditorHtml(c) {
    var tees = teeNames(c);
    var body = "";
    for (var h = 0; h < 18; h++) {
      body += '<div class="ed-hole-card">' +
        '<div class="ed-top"><span class="ed-hole">Hole ' + (h + 1) + "</span>" +
        '<label class="ed-field ed-par-field"><span>Par</span><select class="ed-par" data-h="' + h + '" aria-label="Hole ' + (h + 1) + ' par">' + (c.pars[h] === 6 ? [3, 4, 5, 6] : [3, 4, 5]).map(function (p) { return '<option value="' + p + '"' + (c.pars[h] === p ? " selected" : "") + ">" + p + "</option>"; }).join("") + "</select></label>" +
        '<label class="ed-field ed-name-field"><span>Name (optional)</span><input type="text" class="ed-name" data-h="' + h + '" value="' + esc(c.names[h] || "") + '" aria-label="Hole ' + (h + 1) + ' name"></label></div>' +
        '<div class="ed-tees">' + tees.map(function (t) { return '<label class="ed-field"><span>' + esc(t) + ' yds</span><input type="number" inputmode="numeric" class="ed-yds" data-h="' + h + '" data-tee="' + esc(t) + '" value="' + c.tees[t][h] + '" aria-label="Hole ' + (h + 1) + " " + esc(t) + ' yards"></label>'; }).join("") + "</div>" +
      "</div>";
    }
    return '<div class="card" id="courseEditor"><h3>Edit ' + esc(c.name) + "</h3>" +
      (c.courseNote ? '<p class="muted small">' + esc(c.courseNote) + "</p>" : "") +
      '<div class="ed-list">' + body + "</div>" +
      '<div class="btn-row mt">' +
        (c.builtin ? '<button type="button" class="btn btn-outline" data-restore="' + esc(c.id) + '">Restore Default</button>' : '<button type="button" class="btn btn-outline" data-delete="' + esc(c.id) + '">Delete Course</button>') +
        '<button type="button" class="btn btn-primary" id="doneEdit">Done</button>' +
      "</div></div>";
  }

  function wireCourses() {
    var view = $("coursesView");
    view.onclick = function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.dataset.play) { prefs.courseId = b.dataset.play; prefs.hole = 0; var c = currentCourse(); prefs.tee = currentTee(c); rememberTee(c); DB.savePrefs(prefs); setTab("hole"); }
      else if (b.dataset.edit) { editingCourseId = b.dataset.edit; renderCourses(); var ed = $("courseEditor"); if (ed) ed.scrollIntoView({ behavior: "smooth", block: "start" }); }
      else if (b.dataset.restore) {
        delete overrides[b.dataset.restore]; DB.saveOverrides(overrides); renderCourses(); renderSelectors();
        $("courseMsg").textContent = "Default scorecard restored.";
      } else if (b.dataset.delete) {
        if (!window.confirm("Delete this custom course?")) return;
        custom = custom.filter(function (x) { return x.id !== b.dataset.delete; }); DB.saveCustom(custom);
        if (prefs.courseId === b.dataset.delete) prefs.courseId = "stone-creek";
        editingCourseId = null; DB.savePrefs(prefs); renderCourses(); renderSelectors();
      } else if (b.id === "doneEdit") { editingCourseId = null; renderCourses(); }
      else if (b.id === "addCourseBtn") { addManualCourse(); }
      else if (b.id === "sampleCsv") { download("sample-scorecard.csv", C.SAMPLE_CSV, "text/csv"); }
      else if (b.id === "exportBackup") { exportBackup(); }
    };
    view.onchange = function (e) {
      var t = e.target;
      if (t.id === "uploadFile") { handleUpload(t.files && t.files[0]); t.value = ""; return; }
      if (!editingCourseId) return;
      var list = allCourses();
      var c = list.filter(function (x) { return x.id === editingCourseId; })[0];
      if (!c) return;
      var h = Number(t.getAttribute("data-h"));
      if (t.classList.contains("ed-par")) c.pars[h] = Number(t.value);
      else if (t.classList.contains("ed-name")) c.names[h] = t.value;
      else if (t.classList.contains("ed-yds")) { var v = Number(t.value); c.tees[t.getAttribute("data-tee")][h] = isFinite(v) && v >= 0 ? Math.round(v) : 0; }
      else return;
      saveCourse(c);
      renderSelectors();
      var card = view.querySelector('button[data-edit="' + c.id + '"]');
      card = card && card.closest(".course-card");
      if (card && !card.querySelector(".edited-tag")) {
        var tag = document.createElement("span");
        tag.className = "edited-tag";
        tag.textContent = c.builtin ? "Edited" : "Custom";
        card.querySelector(".course-card-text").appendChild(tag);
      }
      $("courseMsg").textContent = "Saved.";
    };
  }

  function addManualCourse() {
    var name = window.prompt("Course name:", "New Course");
    if (!name) return;
    var location = window.prompt("Location (optional):", "") || "";
    var c = {
      id: "custom-" + C.slugify(name) + "-" + Date.now().toString(36),
      name: name.trim(), location: location.trim(),
      pars: [4, 4, 3, 4, 5, 4, 3, 4, 5, 4, 4, 3, 5, 4, 4, 3, 4, 5],
      names: new Array(18).fill(""),
      tees: { White: new Array(18).fill(0), Blue: new Array(18).fill(0) },
      custom: true
    };
    custom.push(c); DB.saveCustom(custom);
    editingCourseId = c.id;
    renderCourses(); renderSelectors();
    $("courseMsg").textContent = "Course added. Fill in pars and yardages below.";
  }

  function handleUpload(file) {
    if (!file) return;
    readFile(file).then(function (txt) {
      var isCsv = /\.csv$/i.test(file.name) || (!/^\s*[\[{]/.test(txt));
      if (isCsv) {
        var base = file.name.replace(/\.csv$/i, "").replace(/[_-]+/g, " ").trim();
        var res = C.parseCourseCsv(txt, base || "Imported Course");
        custom.push(res.course); DB.saveCustom(custom);
        editingCourseId = res.course.id;
        renderCourses(); renderSelectors();
        $("courseMsg").textContent = "Imported \"" + res.course.name + "\" from CSV." + (res.warnings.length ? " " + res.warnings.join(" ") : "") + " Use Edit to rename it.";
      } else {
        var parsed = C.parseJsonImport(txt);
        if (parsed.type === "backup") {
          applyBackup(parsed.backup);
          renderCourses(); renderSelectors();
          $("courseMsg").textContent = "Backup restored.";
        } else {
          parsed.courses.forEach(function (c) {
            // avoid id collisions with built-ins
            if (builtinById(c.id) || custom.some(function (x) { return x.id === c.id; })) c.id = "custom-" + C.slugify(c.name) + "-" + Date.now().toString(36) + Math.floor(Math.random() * 1000);
            c.custom = true;
            custom.push(c);
          });
          DB.saveCustom(custom);
          editingCourseId = parsed.courses[0].id;
          renderCourses(); renderSelectors();
          $("courseMsg").textContent = "Imported " + parsed.courses.length + " course" + (parsed.courses.length > 1 ? "s" : "") + ".";
        }
      }
    }).catch(function (err) {
      $("courseMsg").textContent = "Upload failed: " + err.message;
    });
  }

  function applyBackup(b) {
    if (b.bag) { bag = DB.sanitizeBag(b.bag); DB.saveBag(bag); }
    if (b.courses && typeof b.courses === "object" && !Array.isArray(b.courses)) {
      if (b.courses.overrides && typeof b.courses.overrides === "object") { overrides = b.courses.overrides; DB.saveOverrides(overrides); }
      if (Array.isArray(b.courses.custom)) { custom = b.courses.custom.map(function (c, i) { return C.normalizeCourse(c, i); }).map(function (c, i) { c.id = b.courses.custom[i].id || c.id; return c; }); DB.saveCustom(custom); }
    } else if (Array.isArray(b.customCourses)) { custom = b.customCourses; DB.saveCustom(custom); }
    if (b.notes && typeof b.notes === "object") { notes = b.notes; DB.saveNotes(notes); }
    // v1 backups have no scorecard keys: leave saved rounds and history untouched.
    if (window.GolfScoreUI && b.scorecard && typeof b.scorecard === "object") window.GolfScoreUI.importData(b.scorecard);
    if (b.prefs && typeof b.prefs === "object") { prefs = Object.assign(DB.defaultPrefs(), b.prefs); DB.savePrefs(prefs); }
  }

  function exportBackup() {
    var data = {
      app: "golf-game-plan", backup: true, version: 1, exportedAt: new Date().toISOString(),
      bag: bag, courses: { overrides: overrides, custom: custom }, notes: notes, prefs: prefs,
      scorecard: window.GolfScoreUI ? window.GolfScoreUI.exportData() : { rounds: {}, history: [] }
    };
    data.version = 2;
    download("golf-game-plan-backup.json", JSON.stringify(data, null, 2), "application/json");
  }

  /* ---------------- utilities ---------------- */

  function readFile(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result)); };
      fr.onerror = function () { reject(new Error("Could not read the file.")); };
      fr.readAsText(file);
    });
  }

  function download(filename, text, type) {
    var blob = new Blob([text], { type: type || "text/plain" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
  }

  /* ---------------- tabs ---------------- */

  var TABS = { hole: "viewHole", all: "viewAll", score: "viewScore", clubs: "viewClubs", courses: "viewCourses" };

  function setTab(tab) {
    if (!TABS[tab]) tab = "hole";
    prefs.tab = tab;
    DB.savePrefs(prefs);
    Object.keys(TABS).forEach(function (k) {
      $(TABS[k]).hidden = k !== tab;
      var btn = document.querySelector('.tab[data-tab="' + k + '"]');
      if (btn) { btn.classList.toggle("tab-on", k === tab); btn.setAttribute("aria-selected", k === tab ? "true" : "false"); }
    });
    // Keep the course banner (and any course tagline) visible on every tab, including My Clubs.
    $("selectorCard").hidden = false;
    renderSelectors();
    if (tab === "hole") renderHole();
    if (tab === "all") renderAll();
    if (tab === "score" && window.GolfScoreUI) window.GolfScoreUI.renderScorecard();
    if (tab === "clubs") renderClubs();
    if (tab === "courses") renderCourses();
    window.scrollTo(0, 0);
  }

  function refreshCurrent() {
    renderSelectors();
    if (prefs.tab === "hole") renderHole();
    else if (prefs.tab === "all") renderAll();
  }

  /* ---------------- setup banner / modal ---------------- */

  function updateBanner() {
    $("setupBanner").hidden = !!bag.setupDone || !!prefs.bannerDismissed;
  }

  function openSetup() {
    setTab("clubs");
    var m = $("setupModal");
    m.hidden = true;
  }

  function maybeShowModal() {
    if (!prefs.modalSeen && !bag.setupDone) $("setupModal").hidden = false;
  }

  /* ---------------- Landing page (v6) ---------------- */
  // Routes use URL hashes only: "" or "#home" = landing, "#course=<id>" = planner on that course,
  // "#clubs" = planner on My Clubs. Deep links (#course=...) skip the landing page.
  var landFilter = "all";
  var landingShown = false;
  var suppressModal = false; // set when the user enters from the landing page

  function storedJson(key) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }

  function parseRoute() {
    var h = String(location.hash || "").replace(/^#/, "");
    if (!h || h === "home") return { view: "home" };
    if (h === "clubs") return { view: "clubs" };
    var m = /^course=([^&]+)/.exec(h);
    if (m) {
      var id = m[1];
      try { id = decodeURIComponent(id); } catch (e) {}
      if (allCourses().some(function (c) { return c.id === id; })) return { view: "course", id: id };
    }
    return { view: "home" };
  }

  function setHash(hash, push) {
    if (location.hash === hash) return;
    try {
      if (push) history.pushState(null, "", hash);
      else history.replaceState(null, "", hash);
    } catch (e) {
      // Some file:// contexts restrict history changes; fall back to assigning the hash.
      if (push) location.hash = hash;
    }
  }

  function courseHash(id) { return "#course=" + encodeURIComponent(id); }

  function syncPlannerHash() {
    if (landingShown) return;
    setHash(courseHash(currentCourse().id), false);
  }

  function rememberTee(course) {
    if (!prefs.teeByCourse || typeof prefs.teeByCourse !== "object") prefs.teeByCourse = {};
    prefs.teeByCourse[course.id] = prefs.tee;
  }

  // Tee for a course picked on the landing page: the tee last used on that course, else its default.
  function landingTee(course) {
    var names = teeNames(course);
    var saved = prefs.teeByCourse && prefs.teeByCourse[course.id];
    if (saved && names.indexOf(saved) !== -1) return saved;
    if (course.id === prefs.courseId && names.indexOf(prefs.tee) !== -1) return prefs.tee;
    return names.indexOf("White") !== -1 ? "White" : names[0];
  }

  function defaultTeeOf(course) {
    var names = teeNames(course);
    return names.indexOf("White") !== -1 ? "White" : names[0];
  }

  function regionGroups(list) {
    var groups = [
      { key: "valdosta", label: "Valdosta / South GA", items: [] },
      { key: "monticello", label: "Monticello / Big Bend, FL", items: [] },
      { key: "emerald", label: "Emerald Coast, FL", items: [] },
      { key: "mine", label: "My Courses", items: [] }
    ];
    list.forEach(function (c) {
      if (!c.builtin) groups[3].items.push(c);
      else if (c.region === "Monticello / Big Bend, FL") groups[1].items.push(c);
      else if (c.region === "Emerald Coast, FL") groups[2].items.push(c);
      else groups[0].items.push(c);
    });
    return groups.filter(function (g) { return g.items.length; });
  }

  // In-progress round: a saved active round with at least one score. Prefer the last selected course.
  function activeRoundInfo() {
    var rounds = storedJson("golfGamePlan.v1.rounds");
    if (!rounds || typeof rounds !== "object") return null;
    var list = allCourses();
    var best = null;
    Object.keys(rounds).forEach(function (k) {
      var r = rounds[k];
      if (!r || typeof r !== "object") return;
      var cid = r.courseId || k;
      var course = list.filter(function (c) { return c.id === cid; })[0];
      if (!course) return;
      var players = Array.isArray(r.players) ? r.players : [];
      var any = false, thru = 0;
      for (var h = 0; h < 18; h++) {
        var hit = players.some(function (p) { return p && Array.isArray(p.scores) && p.scores[h] != null && Number(p.scores[h]) >= 1; });
        if (hit) { any = true; thru = h + 1; }
      }
      if (!any) return;
      var cand = { course: course, round: r, thru: thru, updated: String(r.updatedAt || r.startedAt || "") };
      if (cid === prefs.courseId) cand.current = true;
      if (!best) { best = cand; return; }
      if (cand.current && !best.current) best = cand;
      else if (!!cand.current === !!best.current && cand.updated > best.updated) best = cand;
    });
    return best;
  }

  function resumeInfo() {
    var list = allCourses();
    var act = activeRoundInfo();
    if (act) {
      var hole;
      if (act.course.id === prefs.courseId && prefs.hole >= 0 && prefs.hole <= 17) hole = prefs.hole | 0;
      else hole = Math.min(17, act.thru);
      var tee = act.round.tee && teeNames(act.course).indexOf(act.round.tee) !== -1 ? act.round.tee : landingTee(act.course);
      return { course: act.course, hole: hole, tee: tee, midRound: true, thru: act.thru };
    }
    var savedPrefs = storedJson(DB.KEYS ? DB.KEYS.prefs : "golfGamePlan.v1.prefs");
    if (savedPrefs && typeof savedPrefs === "object" && savedPrefs.courseId) {
      var c = list.filter(function (x) { return x.id === savedPrefs.courseId; })[0];
      if (c) return { course: c, hole: null, tee: landingTee(c), midRound: false };
    }
    return null;
  }

  function clubsSaved() {
    var b = storedJson(DB.KEYS ? DB.KEYS.bag : "golfGamePlan.v1.bag");
    return !!(b && b.setupDone) || !!bag.setupDone;
  }

  function landingCardHtml(c) {
    var pt = C.parTotals(c.pars);
    var tee = defaultTeeOf(c);
    var yds = C.teeTotals(c.tees[tee]).total;
    var n = teeNames(c).length;
    var tags = (c.edited ? '<span class="edited-tag">Edited</span>' : "") + (c.custom ? '<span class="edited-tag">Custom</span>' : "");
    return '<button type="button" class="land-card' + (c.id === prefs.courseId && storedJson("golfGamePlan.v1.prefs") ? " land-card-current" : "") + '" data-land-course="' + esc(c.id) + '">' +
      logoHtml(c, "sm") +
      '<span class="land-card-text">' +
        '<span class="land-card-name">' + esc(c.name) + "</span>" +
        (c.location ? '<span class="land-card-loc">' + esc(c.location) + "</span>" : "") +
        '<span class="land-card-meta">Par ' + pt.total + " · " + esc(tee) + " " + yds.toLocaleString() + ' yds · <span class="nowrap">' + n + (n === 1 ? " tee" : " tees") + "</span></span>" +
        '<span class="land-card-tags">' + tags + "</span>" +
      "</span>" +
      (c.tagline ? '<span class="course-tagline land-card-tagline">' + esc(c.tagline) + "</span>" : "") +
      '<span class="land-card-go" aria-hidden="true">Start →</span>' +
    "</button>";
  }

  function renderLanding() {
    custom = DB.loadCustom();
    overrides = DB.loadOverrides();
    var list = allCourses();
    var groups = regionGroups(list);
    if (!groups.some(function (g) { return g.key === landFilter; })) landFilter = "all";

    var filters = [{ key: "all", label: "All" }].concat(groups.map(function (g) {
      return { key: g.key, label: g.key === "monticello" ? "Monticello, FL" : g.label };
    }));
    $("landFilters").innerHTML = filters.map(function (f) {
      var on = f.key === landFilter;
      return '<button type="button" class="land-filter' + (on ? " land-filter-on" : "") + '" data-land-filter="' + f.key + '" aria-pressed="' + (on ? "true" : "false") + '">' + esc(f.label) + "</button>";
    }).join("");

    $("landCourseGroups").innerHTML = groups.filter(function (g) { return landFilter === "all" || g.key === landFilter; }).map(function (g) {
      return '<div class="land-group" data-land-group="' + g.key + '">' +
        '<h3 class="land-group-title"><span>' + esc(g.label) + '</span> <span class="land-group-count">' + g.items.length + "</span></h3>" +
        '<div class="land-cards">' + g.items.map(landingCardHtml).join("") + "</div></div>";
    }).join("");

    var res = resumeInfo();
    var box = $("landResume");
    if (res) {
      var sub = res.midRound
        ? "Hole " + (res.hole + 1) + " · " + res.tee + " Tees · round in progress (thru " + res.thru + ")"
        : res.tee + " Tees";
      box.innerHTML = '<button type="button" class="land-resume-btn" id="landResumeBtn" data-course="' + esc(res.course.id) + '"' +
        (res.hole != null ? ' data-hole="' + res.hole + '"' : "") + ' data-tee="' + esc(res.tee) + '">' +
        '<span class="land-resume-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>' +
        '<span class="land-resume-text"><span class="land-resume-kicker">' + (res.midRound ? "Resume round" : "Continue") + "</span>" +
        '<span class="land-resume-title">' + (res.midRound ? "Resume " : "Continue ") + esc(res.course.name) + "</span>" +
        '<span class="land-resume-sub">' + esc(sub) + "</span></span>" +
        '<span class="land-resume-arrow" aria-hidden="true">›</span></button>';
      box.hidden = false;
    } else {
      box.innerHTML = "";
      box.hidden = true;
    }
    $("landClubsBtn").textContent = clubsSaved() ? "Edit My Clubs" : "Set Up My Clubs";
  }

  function showLanding(opts) {
    opts = opts || {};
    landingShown = true;
    $("setupModal").hidden = true;
    $("plannerApp").hidden = true;
    $("landing").hidden = false;
    renderLanding();
    if (opts.push) setHash("#home", true);
    window.scrollTo(0, 0);
  }

  function enterPlanner(opts) {
    opts = opts || {};
    landingShown = false;
    $("landing").hidden = true;
    $("plannerApp").hidden = false;
    suppressModal = !!opts.fromLanding;
    if (opts.courseId) {
      var c = allCourses().filter(function (x) { return x.id === opts.courseId; })[0];
      if (c) {
        var same = c.id === prefs.courseId;
        prefs.tee = opts.tee && teeNames(c).indexOf(opts.tee) !== -1 ? opts.tee : landingTee(c);
        prefs.courseId = c.id;
        if (opts.hole != null) prefs.hole = Math.max(0, Math.min(17, opts.hole | 0));
        else if (!same) prefs.hole = 0;
        rememberTee(c);
        DB.savePrefs(prefs);
      }
    }
    if (window.GolfScoreUI && window.GolfScoreUI.reload) window.GolfScoreUI.reload();
    setTab(opts.tab || "hole");
    updateBanner();
    if (suppressModal) $("setupModal").hidden = true;
    else maybeShowModal();
    if (opts.push) setHash(courseHash(currentCourse().id), true);
    else if (!opts.skipHash) syncPlannerHash();
    window.scrollTo(0, 0);
  }

  function applyRoute() {
    var r = parseRoute();
    if (r.view === "home") { showLanding(); return; }
    if (r.view === "clubs") {
      if (landingShown || $("plannerApp").hidden) enterPlanner({ tab: "clubs", fromLanding: true });
      else setTab("clubs");
      return;
    }
    // Deep link to a course.
    var same = r.id === prefs.courseId;
    enterPlanner({ courseId: r.id, fromLanding: false, hole: same ? null : 0 });
  }

  function wireLanding() {
    $("landing").addEventListener("click", function (e) {
      var f = e.target.closest("[data-land-filter]");
      if (f) { landFilter = f.getAttribute("data-land-filter"); renderLanding(); return; }
      var card = e.target.closest("[data-land-course]");
      if (card) { enterPlanner({ courseId: card.getAttribute("data-land-course"), tab: "hole", fromLanding: true, push: true }); return; }
      var rb = e.target.closest("#landResumeBtn");
      if (rb) {
        var hole = rb.hasAttribute("data-hole") ? Number(rb.getAttribute("data-hole")) : null;
        enterPlanner({ courseId: rb.getAttribute("data-course"), tee: rb.getAttribute("data-tee"), hole: hole, tab: "hole", fromLanding: true, push: true });
        return;
      }
      var pick = e.target.closest("#landPickBtn");
      if (pick) {
        e.preventDefault();
        var tgt = $("landCourses");
        if (tgt && tgt.scrollIntoView) tgt.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      if (e.target.closest("#landClubsBtn")) {
        enterPlanner({ tab: "clubs", fromLanding: true, skipHash: true });
        setHash("#clubs", true);
      }
    });
    $("homeBtn").addEventListener("click", function () { showLanding({ push: true }); });
    window.addEventListener("hashchange", applyRoute);
    window.addEventListener("popstate", applyRoute);
  }

  /* ---------------- init ---------------- */

  function init() {
    if (window.GolfScoreUI) window.GolfScoreUI.attach({
      course: currentCourse,
      tee: currentTee,
      prefs: function () { return prefs; },
      bag: function () { return bag; },
      esc: esc,
      logoHtml: logoHtml,
      setTab: setTab,
      renderHole: renderHole,
      renderAll: renderAll
    });
    $("courseSelect").addEventListener("change", function (e) {
      prefs.courseId = e.target.value;
      var c = currentCourse();
      prefs.tee = teeNames(c).indexOf("White") !== -1 ? "White" : teeNames(c)[0];
      prefs.hole = 0;
      rememberTee(currentCourse());
      DB.savePrefs(prefs); refreshCurrent();
      syncPlannerHash();
      if (prefs.tab === "courses") renderCourses();
      if (prefs.tab === "score" && window.GolfScoreUI) window.GolfScoreUI.renderScorecard();
    });
    $("teeSelect").addEventListener("change", function (e) { prefs.tee = e.target.value; rememberTee(currentCourse()); DB.savePrefs(prefs); if (window.GolfScoreUI) window.GolfScoreUI.onTeeChange(); refreshCurrent(); if (prefs.tab === "score" && window.GolfScoreUI) window.GolfScoreUI.renderScorecard(); });

    document.querySelector(".tabs").addEventListener("click", function (e) {
      var b = e.target.closest(".tab"); if (b) setTab(b.dataset.tab);
    });

    document.body.addEventListener("click", function (e) {
      var p = e.target.closest(".pill[data-cond]");
      if (p) { prefs.condition = p.dataset.cond; DB.savePrefs(prefs); refreshCurrent(); return; }
      var j = e.target.closest(".jump[data-hole]");
      if (j) { prefs.hole = Number(j.dataset.hole); DB.savePrefs(prefs); renderHole(); return; }
      if (e.target.closest(".all-score")) return;
      var row = e.target.closest(".all-row[data-hole]");
      if (row) { prefs.hole = Number(row.dataset.hole); DB.savePrefs(prefs); setTab("hole"); }
    });

    $("prevHole").addEventListener("click", function () { if (prefs.hole > 0) { prefs.hole--; DB.savePrefs(prefs); renderHole(); } });
    $("nextHole").addEventListener("click", function () { if (prefs.hole < 17) { prefs.hole++; DB.savePrefs(prefs); renderHole(); } });

    $("bannerSetup").addEventListener("click", openSetup);
    $("bannerDismiss").addEventListener("click", function () { prefs.bannerDismissed = true; DB.savePrefs(prefs); updateBanner(); });
    $("modalSetup").addEventListener("click", function () { $("setupModal").hidden = true; bag.setupDone = true; DB.saveBag(bag); openSetup(); });
    $("modalSetup").addEventListener("click", function () { prefs.modalSeen = true; DB.savePrefs(prefs); }, true);
    $("modalLater").addEventListener("click", function () { $("setupModal").hidden = true; prefs.modalSeen = true; prefs.bannerDismissed = false; DB.savePrefs(prefs); updateBanner(); });

    // Mark setup done once the player edits clubs.
    $("clubsView").addEventListener("change", function () { if (!bag.setupDone) { bag.setupDone = true; DB.saveBag(bag); updateBanner(); } });

    wireLanding();
    updateBanner();
    applyRoute();
  }

  /* What the finder, scanner and crew tools may use. */
  window.GolfApp = {
    courses: allCourses,
    course: currentCourse,
    tee: function () { return currentTee(currentCourse()); },
    prefs: function () { return prefs; },
    bag: function () { return bag; },
    clubs: function () {
      return bag.clubs.filter(function (c) { return c.inBag && Number(c.full) > 0; }).map(function (c) {
        return { name: c.name, fullYards: Number(c.full), punchYards: punchOf(c) };
      });
    },
    /* Add a course to My Courses, or update it if it is already there. */
    putCourse: function (course) {
      course.custom = true;
      custom = custom.filter(function (c) { return c.id !== course.id; }).concat(course);
      DB.saveCustom(custom);
      if (landingShown) renderLanding();
      else { renderSelectors(); if (prefs.tab === "courses") renderCourses(); }
    },
    openCourse: function (id, tab) { enterPlanner({ courseId: id, tab: tab || "hole", fromLanding: true, push: true }); }
  };

  // The scripts sit at the end of the page, so everything init needs is already there.
  init();
})();
