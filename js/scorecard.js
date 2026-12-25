/* Golf Game Plan — scorecard math, score badges (blue inline SVG icons), rounds & history storage. */
(function (root) {
  "use strict";

  var PREFIX = "golfGamePlan.v1.";
  var KEYS = { rounds: PREFIX + "rounds", history: PREFIX + "roundHistory" };
  var MAX_PLAYERS = 4;
  var MAX_SCORE = 15;
  var MAX_PUTTS = 9;

  /* ---------------- storage ---------------- */
  var memory = {};
  function store() {
    try { var s = root.localStorage; var k = "__ggp_sc_test__"; s.setItem(k, "1"); s.removeItem(k); return s; }
    catch (e) { return null; }
  }
  function load(key, fallback) {
    var raw = null, s = store();
    try { raw = s ? s.getItem(key) : memory[key]; } catch (e) { raw = memory[key]; }
    if (raw == null) return fallback;
    try { return JSON.parse(raw); } catch (e) { return fallback; }
  }
  function save(key, value) {
    var raw = JSON.stringify(value);
    memory[key] = raw;
    var s = store();
    try { if (s) s.setItem(key, raw); return true; } catch (e) { return false; }
  }

  /* ---------------- helpers ---------------- */
  function uid(p) { return (p || "id") + "-" + Date.now().toString(36) + "-" + Math.floor(Math.random() * 1e6).toString(36); }
  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }
  function nulls() { var a = []; for (var i = 0; i < 18; i++) a.push(null); return a; }
  function cleanScore(v) {
    if (v === null || v === undefined || v === "") return null;
    var n = Math.round(Number(v));
    return isFinite(n) && n >= 1 && n <= MAX_SCORE ? n : null;
  }
  function cleanPutts(v) {
    if (v === null || v === undefined || v === "") return null;
    var n = Math.round(Number(v));
    return isFinite(n) && n >= 0 && n <= MAX_PUTTS ? n : null;
  }
  function arr18(a, fn) {
    var out = nulls();
    if (Array.isArray(a)) for (var i = 0; i < 18; i++) out[i] = fn(a[i]);
    return out;
  }
  function cleanName(n, fallback) {
    n = n == null ? "" : String(n).trim().slice(0, 24);
    return n || fallback;
  }
  function cleanDate(d) { return typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : todayISO(); }


  /* ---------------- hole details (v5 Add Score modal) ---------------- */
  // details[hole] = null | { baseScore, teeShot: null|"fairway"|"green"|"left"|"right", sand, water, ob, obPenalty: 1|2 }
  // scores[hole] always holds the FINAL score (base + penalties), so every existing total/icon/dropdown keeps working.
  var MAX_HAZARD = 9;
  var TEE_SHOTS = ["fairway", "green", "left", "right"];
  var OB_PREF_KEY = PREFIX + "obPenalty";

  function cleanCount(v) {
    var n = Math.round(Number(v));
    return isFinite(n) && n > 0 ? Math.min(MAX_HAZARD, n) : 0;
  }
  function cleanObPenalty(v) { return Number(v) === 1 ? 1 : 2; }
  function cleanTeeShot(v) { return TEE_SHOTS.indexOf(v) >= 0 ? v : null; }

  function calcPenaltyStrokes(detail) {
    if (!detail || typeof detail !== "object") return 0;
    return cleanCount(detail.water) * 1 + cleanCount(detail.ob) * cleanObPenalty(detail.obPenalty);
  }
  function calcFinalScore(baseScore, detail) {
    var b = cleanScore(baseScore);
    if (b == null) return null;
    return b + calcPenaltyStrokes(detail);
  }
  function detailTracked(d) {
    return !!(d && (d.teeShot || d.sand > 0 || d.water > 0 || d.ob > 0));
  }

  // Clean one hole detail against the stored final score so baseScore + penalties === final always holds.
  function sanitizeDetail(d, finalScore) {
    if (!d || typeof d !== "object" || Array.isArray(d)) return null;
    var fin = cleanScore(finalScore);
    if (fin == null) return null;
    var out = {
      baseScore: null,
      teeShot: cleanTeeShot(d.teeShot),
      sand: cleanCount(d.sand),
      water: cleanCount(d.water),
      ob: cleanCount(d.ob),
      obPenalty: cleanObPenalty(d.obPenalty)
    };
    var pen = calcPenaltyStrokes(out);
    if (fin - pen >= 1) out.baseScore = fin - pen;
    else { out.water = 0; out.ob = 0; out.baseScore = fin; }
    return detailTracked(out) ? out : null;
  }
  function sanitizeDetails(a, scores) {
    var out = nulls();
    if (Array.isArray(a)) for (var i = 0; i < 18; i++) out[i] = sanitizeDetail(a[i], scores[i]);
    return out;
  }
  function ensureDetails(p) {
    if (!p.details || !Array.isArray(p.details)) p.details = sanitizeDetails(null, p.scores);
    return p.details;
  }

  // Quick dropdown changed the final score on a hole. Keep tee shot / sand; keep penalties if they still fit.
  function applyDropdownScore(player, h, newScore) {
    if (!player) return;
    var v = cleanScore(newScore);
    player.scores[h] = v;
    var det = ensureDetails(player);
    var d = det[h];
    if (!d) return;
    if (v == null) { det[h] = null; return; }
    var pen = calcPenaltyStrokes(d);
    if (v - pen >= 1) d.baseScore = v - pen;
    else { d.water = 0; d.ob = 0; d.baseScore = v; }
    if (!detailTracked(d)) det[h] = null;
  }

  // Save from the modal. Returns the final score, or null if base score missing / final above MAX_SCORE.
  function applyModalScore(player, h, draft) {
    if (!player || !draft) return null;
    var base = cleanScore(draft.baseScore);
    if (base == null) return null;
    var d = {
      baseScore: base,
      teeShot: cleanTeeShot(draft.teeShot),
      sand: cleanCount(draft.sand),
      water: cleanCount(draft.water),
      ob: cleanCount(draft.ob),
      obPenalty: cleanObPenalty(draft.obPenalty)
    };
    var fin = base + calcPenaltyStrokes(d);
    if (fin > MAX_SCORE) return null;
    player.scores[h] = fin;
    ensureDetails(player)[h] = detailTracked(d) ? d : null;
    if (draft.putts !== undefined) player.putts[h] = cleanPutts(draft.putts);
    return fin;
  }

  function clearHole(player, h) {
    if (!player) return;
    player.scores[h] = null;
    player.putts[h] = null;
    ensureDetails(player)[h] = null;
  }

  function getDetail(player, h) {
    if (!player || !Array.isArray(player.details)) return null;
    return player.details[h] || null;
  }

  // Compact tags: FW, G, L, R, S (or S×2), W+1, OB+2
  function detailTags(d) {
    if (!d) return [];
    var t = [];
    if (d.teeShot === "fairway") t.push("FW");
    else if (d.teeShot === "green") t.push("G");
    else if (d.teeShot === "left") t.push("L");
    else if (d.teeShot === "right") t.push("R");
    if (d.sand > 0) t.push(d.sand > 1 ? "S×" + d.sand : "S");
    if (d.water > 0) t.push("W+" + d.water);
    if (d.ob > 0) t.push("OB+" + d.ob * cleanObPenalty(d.obPenalty));
    return t;
  }

  function computeRoundStats(round, course, playerIdx) {
    var st = { firHit: 0, firChances: 0, gir3Hit: 0, gir3Chances: 0, left: 0, right: 0, sand: 0, water: 0, ob: 0, penaltyStrokes: 0, trackedHoles: 0 };
    var p = round && round.players ? round.players[playerIdx || 0] : null;
    if (!p) return st;
    var pars = (course && Array.isArray(course.pars)) ? course.pars : [];
    for (var i = 0; i < 18; i++) {
      var d = getDetail(p, i);
      if (!detailTracked(d) || p.scores[i] == null) continue;
      st.trackedHoles++;
      var par = Number(pars[i]) || 4;
      if (d.teeShot) {
        if (par === 3) { st.gir3Chances++; if (d.teeShot === "green") st.gir3Hit++; }
        else if (par >= 4) { st.firChances++; if (d.teeShot === "fairway") st.firHit++; }
        if (d.teeShot === "left") st.left++;
        if (d.teeShot === "right") st.right++;
      }
      st.sand += d.sand; st.water += d.water; st.ob += d.ob;
      st.penaltyStrokes += calcPenaltyStrokes(d);
    }
    return st;
  }

  function statsLine(st) {
    return "Fairways " + st.firHit + "/" + st.firChances + " · Par 3 Greens " + st.gir3Hit + "/" + st.gir3Chances +
      " · Misses L " + st.left + " · R " + st.right + " · Sand " + st.sand + " · Water " + st.water + " · OB " + st.ob +
      " · Penalties +" + st.penaltyStrokes;
  }

  function loadObPref() { return cleanObPenalty(load(OB_PREF_KEY, 2)); }
  function saveObPref(v) { return save(OB_PREF_KEY, cleanObPenalty(v)); }

  function newPlayer(name) {
    return { id: uid("p"), name: cleanName(name, "Me"), scores: nulls(), putts: nulls(), details: nulls() };
  }

  function sanitizePlayer(p, i) {
    p = p && typeof p === "object" ? p : {};
    var scores = arr18(p.scores, cleanScore);
    return {
      id: p.id ? String(p.id) : uid("p"),
      name: cleanName(p.name, i === 0 ? "Me" : "Player " + (i + 1)),
      scores: scores,
      putts: arr18(p.putts, cleanPutts),
      details: sanitizeDetails(p.details, scores)
    };
  }

  function newRound(courseId, tee, firstName) {
    return {
      courseId: String(courseId),
      tee: tee ? String(tee) : "",
      date: todayISO(),
      trackPutts: false,
      players: [newPlayer(firstName || "Me")],
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function sanitizeRound(r, courseId) {
    if (!r || typeof r !== "object") return null;
    var players = Array.isArray(r.players) ? r.players.slice(0, MAX_PLAYERS).map(sanitizePlayer) : [];
    if (!players.length) players = [newPlayer("Me")];
    return {
      courseId: String(r.courseId || courseId || ""),
      tee: r.tee ? String(r.tee) : "",
      date: cleanDate(r.date),
      trackPutts: !!r.trackPutts,
      players: players,
      startedAt: r.startedAt || null,
      updatedAt: r.updatedAt || null
    };
  }

  function loadRounds() {
    var o = load(KEYS.rounds, {});
    var out = {};
    if (o && typeof o === "object" && !Array.isArray(o)) {
      Object.keys(o).forEach(function (k) { var r = sanitizeRound(o[k], k); if (r) out[k] = r; });
    }
    return out;
  }
  function saveRounds(o) { return save(KEYS.rounds, o || {}); }

  function numArr18(a) {
    var out = [];
    for (var i = 0; i < 18; i++) { var v = Array.isArray(a) ? Number(a[i]) : NaN; out.push(isFinite(v) ? v : 0); }
    return out;
  }

  function sanitizeHistoryEntry(h) {
    if (!h || typeof h !== "object") return null;
    var pars = numArr18(h.pars), yards = numArr18(h.yards);
    var players = (Array.isArray(h.players) ? h.players : []).slice(0, MAX_PLAYERS).map(sanitizePlayer);
    if (!players.length) players = [newPlayer("Me")];
    return {
      id: h.id ? String(h.id) : uid("r"),
      savedAt: h.savedAt || new Date().toISOString(),
      date: cleanDate(h.date),
      courseId: String(h.courseId || ""),
      courseName: String(h.courseName || "Course"),
      tee: h.tee ? String(h.tee) : "",
      pars: pars,
      yards: yards,
      totalYards: isFinite(Number(h.totalYards)) ? Number(h.totalYards) : yards.reduce(function (a, b) { return a + b; }, 0),
      trackPutts: !!h.trackPutts,
      players: players
    };
  }
  function loadHistory() {
    var a = load(KEYS.history, []);
    if (!Array.isArray(a)) return [];
    return a.map(sanitizeHistoryEntry).filter(Boolean);
  }
  function saveHistory(a) { return save(KEYS.history, Array.isArray(a) ? a : []); }

  /* ---------------- math ---------------- */
  function sumRange(arr, from, to) {
    var s = 0, n = 0;
    for (var i = from; i < to; i++) if (arr[i] != null) { s += arr[i]; n++; }
    return { sum: s, count: n };
  }

  // Totals for one player. vs-par only counts holes that have a score.
  function playerTotals(scores, pars, putts) {
    scores = arr18(scores, cleanScore);
    pars = numArr18(pars);
    function side(from, to) {
      var strokes = 0, par = 0, played = 0, puttSum = 0, puttCount = 0;
      for (var i = from; i < to; i++) {
        if (scores[i] != null) { strokes += scores[i]; par += pars[i]; played++; }
        if (putts && putts[i] != null) { puttSum += putts[i]; puttCount++; }
      }
      return { strokes: strokes, par: par, played: played, vsPar: strokes - par, putts: puttSum, puttsHoles: puttCount };
    }
    var out = side(0, 9), inn = side(9, 18), total = side(0, 18);
    var thru = 0;
    for (var i = 17; i >= 0; i--) if (scores[i] != null) { thru = i + 1; break; }
    return { out: out, inn: inn, total: total, played: total.played, thru: thru };
  }

  function roundThru(round) {
    var t = 0;
    (round.players || []).forEach(function (p) {
      for (var i = 17; i >= 0; i--) if (p.scores[i] != null) { if (i + 1 > t) t = i + 1; break; }
    });
    return t;
  }

  function roundHasScores(round) {
    if (!round) return false;
    return (round.players || []).some(function (p) {
      return p.scores.some(function (s) { return s != null; }) || p.putts.some(function (s) { return s != null; });
    });
  }

  function fmtVs(v, played) {
    if (played === 0 || v == null) return "—";
    if (v === 0) return "E";
    return v > 0 ? "+" + v : "−" + Math.abs(v);
  }

  /* ---------------- badges ---------------- */
  // Precedence (top to bottom):
  // 1 ace (1) · 2 snowman (8) · 3 white flag (>=10) · 4 albatross (<= par-3) · 5 eagle (par-2)
  // 6 birdie (par-1) · 7 hockey stick (7) · 8 par · 9 bogey (par+1) · 10 triple+ (>= par+3) · 11 double (par+2)
  function classify(score, par) {
    if (score == null) return "none";
    score = Number(score); par = Number(par) || 4;
    if (score === 1) return "ace";
    if (score === 8) return "snowman";
    if (score >= 10) return "flag";
    if (score <= par - 3) return "albatross";
    if (score === par - 2) return "eagle";
    if (score === par - 1) return "birdie";
    if (score === 7) return "hockey";
    if (score === par) return "par";
    if (score === par + 1) return "bogey";
    if (score >= par + 3) return "triple";
    if (score === par + 2) return "double";
    return "par";
  }

  var KIND_LABEL = {
    ace: "Hole in One", snowman: "Snowman", flag: "Double Digits", albatross: "Albatross", eagle: "Eagle",
    birdie: "Birdie", hockey: "Hockey Stick", par: "Par", bogey: "Bogey", triple: "Triple Bogey+", double: "Double Bogey", none: ""
  };

  function badgeTitle(score, par) {
    var k = classify(score, par);
    if (k === "none") return "No score";
    var d = score - par;
    var vs = d === 0 ? "E" : d > 0 ? "+" + d : "−" + Math.abs(d);
    if (k === "par") return "Par: " + score + " (E)";
    return score + " (" + KIND_LABEL[k] + ", " + vs + ")";
  }

  var NAVY = "#0B2545", COBALT = "#1254A1", STEEL = "#2D6EB5", SKY = "#5B92CC", ICE = "#DCE8F6", WHITE = "#FFFFFF";

  var ICONS = {
    ace: '<path d="M6 3h12v3a6 6 0 0 1-12 0z" fill="' + COBALT + '"/>' +
      '<path d="M6 4H3.5a2.5 2.5 0 0 0 2.7 3.6M18 4h2.5a2.5 2.5 0 0 1-2.7 3.6" fill="none" stroke="' + NAVY + '" stroke-width="1.4"/>' +
      '<rect x="10.8" y="11.5" width="2.4" height="4" fill="' + NAVY + '"/><rect x="7.5" y="15.5" width="9" height="2.2" rx="0.6" fill="' + NAVY + '"/>' +
      '<path d="M12 4.6l.8 1.6 1.7.2-1.3 1.2.3 1.7-1.5-.8-1.5.8.3-1.7-1.3-1.2 1.7-.2z" fill="' + WHITE + '"/>',
    snowman: '<circle cx="12" cy="16" r="5.2" fill="' + WHITE + '" stroke="' + NAVY + '" stroke-width="1.3"/>' +
      '<circle cx="12" cy="8.6" r="3.8" fill="' + WHITE + '" stroke="' + NAVY + '" stroke-width="1.3"/>' +
      '<rect x="7.6" y="3.6" width="8.8" height="1.6" rx="0.5" fill="' + COBALT + '"/><rect x="9.2" y="0.8" width="5.6" height="3.2" rx="0.5" fill="' + COBALT + '"/>' +
      '<path d="M8.4 11.6h7.2v1.6H8.4z" fill="' + STEEL + '"/><path d="M14.2 12.4l2.2 3.2-1.5.6-1.4-2.6z" fill="' + SKY + '"/>' +
      '<circle cx="10.7" cy="8.2" r="0.7" fill="' + NAVY + '"/><circle cx="13.3" cy="8.2" r="0.7" fill="' + NAVY + '"/>' +
      '<circle cx="12" cy="14.6" r="0.75" fill="' + NAVY + '"/><circle cx="12" cy="17.4" r="0.75" fill="' + NAVY + '"/>',
    flag: '<path d="M6 2v20" stroke="' + NAVY + '" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="M7 3.2h12.5l-2.6 4.2 2.6 4.2H7z" fill="' + WHITE + '" stroke="' + COBALT + '" stroke-width="1.5" stroke-linejoin="round"/>',
    albatross: '<path d="M3.5 17.5h17v2.6h-17z" fill="' + COBALT + '"/>' +
      '<path d="M3.5 17.5L2.6 7.2l5.2 4.3L12 4.2l4.2 7.3 5.2-4.3-.9 10.3z" fill="' + STEEL + '" stroke="' + NAVY + '" stroke-width="1.1" stroke-linejoin="round"/>' +
      '<circle cx="12" cy="18.8" r="0.9" fill="' + WHITE + '"/><circle cx="7.4" cy="18.8" r="0.8" fill="' + ICE + '"/><circle cx="16.6" cy="18.8" r="0.8" fill="' + ICE + '"/>',
    eagle: '<path d="M12 11.2C8.6 6.2 4.4 4.6 0.8 6.4c2.6 0.6 4.2 1.8 5.4 3.4-2.2-0.2-4.2 0.4-5.6 1.8 3.2 0.2 5.6 1.4 7.4 3.4 1.3 1.5 2.6 2.4 4 2.8 1.4-.4 2.7-1.3 4-2.8 1.8-2 4.2-3.2 7.4-3.4-1.4-1.4-3.4-2-5.6-1.8 1.2-1.6 2.8-2.8 5.4-3.4-3.6-1.8-7.8-.2-11.2 4.8z" fill="' + NAVY + '"/>' +
      '<path d="M12 8.4c-1.2 0-2 1.1-2 2.6 0 2.6 0.9 5.2 2 6.8 1.1-1.6 2-4.2 2-6.8 0-1.5-.8-2.6-2-2.6z" fill="' + SKY + '"/>' +
      '<path d="M10.4 6.4c0-1.3 0.8-2.2 1.9-2.2 1 0 1.7 0.7 1.8 1.6l2.1 1-2 .7c-.3.7-.9 1.1-1.7 1.1-1.2 0-2.1-.9-2.1-2.2z" fill="' + WHITE + '" stroke="' + NAVY + '" stroke-width="0.7"/>' +
      '<circle cx="12.4" cy="5.6" r="0.45" fill="' + NAVY + '"/>',
    birdie: "Birdie", hockey: "Hockey Stick", par: "Par", bogey: "Bogey", triple: "Triple Bogey+", double: "Double Bogey", none: ""
  };

  function badgeTitle(score, par) {
    var k = classify(score, par);
    if (k === "none") return "No score";
    var d = score - par;
    var vs = d === 0 ? "E" : d > 0 ? "+" + d : "−" + Math.abs(d);
    if (k === "par") return "Par: " + score + " (E)";
    return score + " (" + KIND_LABEL[k] + ", " + vs + ")";
  }

  var NAVY = "#0B2545", COBALT = "#1254A1", STEEL = "#2D6EB5", SKY = "#5B92CC", ICE = "#DCE8F6", WHITE = "#FFFFFF";

  var ICONS = {
    ace: '<path d="M6 3h12v3a6 6 0 0 1-12 0z" fill="' + COBALT + '"/>' +
      '<path d="M6 4H3.5a2.5 2.5 0 0 0 2.7 3.6M18 4h2.5a2.5 2.5 0 0 1-2.7 3.6" fill="none" stroke="' + NAVY + '" stroke-width="1.4"/>' +
      '<rect x="10.8" y="11.5" width="2.4" height="4" fill="' + NAVY + '"/><rect x="7.5" y="15.5" width="9" height="2.2" rx="0.6" fill="' + NAVY + '"/>' +
      '<path d="M12 4.6l.8 1.6 1.7.2-1.3 1.2.3 1.7-1.5-.8-1.5.8.3-1.7-1.3-1.2 1.7-.2z" fill="' + WHITE + '"/>',
    snowman: '<circle cx="12" cy="16" r="5.2" fill="' + WHITE + '" stroke="' + NAVY + '" stroke-width="1.3"/>' +
      '<circle cx="12" cy="8.6" r="3.8" fill="' + WHITE + '" stroke="' + NAVY + '" stroke-width="1.3"/>' +
      '<rect x="7.6" y="3.6" width="8.8" height="1.6" rx="0.5" fill="' + COBALT + '"/><rect x="9.2" y="0.8" width="5.6" height="3.2" rx="0.5" fill="' + COBALT + '"/>' +
      '<path d="M8.4 11.6h7.2v1.6H8.4z" fill="' + STEEL + '"/><path d="M14.2 12.4l2.2 3.2-1.5.6-1.4-2.6z" fill="' + SKY + '"/>' +
      '<circle cx="10.7" cy="8.2" r="0.7" fill="' + NAVY + '"/><circle cx="13.3" cy="8.2" r="0.7" fill="' + NAVY + '"/>' +
      '<circle cx="12" cy="14.6" r="0.75" fill="' + NAVY + '"/><circle cx="12" cy="17.4" r="0.75" fill="' + NAVY + '"/>',
    flag: '<path d="M6 2v20" stroke="' + NAVY + '" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="M7 3.2h12.5l-2.6 4.2 2.6 4.2H7z" fill="' + WHITE + '" stroke="' + COBALT + '" stroke-width="1.5" stroke-linejoin="round"/>',
    albatross: '<path d="M3.5 17.5h17v2.6h-17z" fill="' + COBALT + '"/>' +
      '<path d="M3.5 17.5L2.6 7.2l5.2 4.3L12 4.2l4.2 7.3 5.2-4.3-.9 10.3z" fill="' + STEEL + '" stroke="' + NAVY + '" stroke-width="1.1" stroke-linejoin="round"/>' +
      '<circle cx="12" cy="18.8" r="0.9" fill="' + WHITE + '"/><circle cx="7.4" cy="18.8" r="0.8" fill="' + ICE + '"/><circle cx="16.6" cy="18.8" r="0.8" fill="' + ICE + '"/>',
    eagle: '<path d="M12 12.5C9.5 8.5 5.5 6.5 1.5 7.5c2.2 1 3.4 2.2 4.2 3.6-1.6-.2-3 .1-4.2 1 2.6.6 4.6 1.8 6.2 3.6 1.4 1.6 2.8 2.6 4.3 3.1 1.5-.5 2.9-1.5 4.3-3.1 1.6-1.8 3.6-3 6.2-3.6-1.2-.9-2.6-1.2-4.2-1 .8-1.4 2-2.6 4.2-3.6-4-1-8 1-10.5 5z" fill="' + NAVY + '"/>' +
      '<path d="M12 9.2c-1.3 0-2.2 1.2-2.2 2.8 0 2.4 1 4.6 2.2 6 1.2-1.4 2.2-3.6 2.2-6 0-1.6-.9-2.8-2.2-2.8z" fill="' + SKY + '"/>' +
      '<path d="M10.6 6.2a1.9 1.9 0 1 1 3.2 1.2l1.6.8-1.8.6c-.4.6-1 .9-1.6.9-1.1 0-2-1-2-2.1 0-.6.2-1 .6-1.4z" fill="' + WHITE + '" stroke="' + NAVY + '" stroke-width="0.8"/>' +
      '<circle cx="12.2" cy="6.6" r="0.5" fill="' + NAVY + '"/>',
    birdie: '<path d="M4 19.5c-1.4-1-2-2.4-1.8-4" stroke="' + NAVY + '" stroke-width="1.3" fill="none" stroke-linecap="round"/>' +
      '<path d="M5.2 14.2c0-3.6 2.8-6.4 6.3-6.4 2.2 0 3.6 1 4.5 2.3l3.4 1.3-3.2 1.2c-.2 3.6-3 6.2-6.4 6.2-1.8 0-3.4-.7-4.6-1.8z" fill="' + COBALT + '"/>' +
      '<circle cx="12.6" cy="10.6" r="0.9" fill="' + WHITE + '"/>' +
      '<path d="M7.4 13.2c1.8-.6 3.8-.2 5.2 1.2-1.6 1.6-3.8 1.8-5.6.8z" fill="' + SKY + '"/>' +
      '<path d="M6.2 17.4L4.4 20" stroke="' + NAVY + '" stroke-width="1.2" stroke-linecap="round"/>',
    hockey: '<path d="M17.8 2.6L9.4 17.2" stroke="' + COBALT + '" stroke-width="2.6" stroke-linecap="round"/>' +
      '<path d="M9.4 17.2c-.8 1.6-2.4 2.6-4.6 2.6H3.2" stroke="' + NAVY + '" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<ellipse cx="17.6" cy="20.4" rx="3.4" ry="1.3" fill="' + STEEL + '"/>',
    triple: '<path d="M7 14.5a3.6 3.6 0 0 1 .6-7.1A4.6 4.6 0 0 1 16.4 8a3.3 3.3 0 0 1 .3 6.5z" fill="' + SKY + '" stroke="' + NAVY + '" stroke-width="1.1" stroke-linejoin="round"/>' +
      '<path d="M7.6 17l-.9 2.4M12 17l-.9 2.4M16.4 17l-.9 2.4" stroke="' + COBALT + '" stroke-width="1.6" stroke-linecap="round"/>'
  };

  function iconSvg(kind, cls) {
    if (!ICONS[kind]) return "";
    return '<svg class="sc-ico sc-ico-' + kind + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' + ICONS[kind] + "</svg>";
  }

  // Badge HTML: shape marker + icon + number. Always shows the real stroke number.
  function badgeHtml(score, par, opts) {
    opts = opts || {};
    var k = classify(score, par);
    if (k === "none") return opts.showEmpty ? '<span class="sc-badge mk-none" aria-hidden="true">—</span>' : "";
    var title = badgeTitle(score, par);
    var d = score - par;
    var vs = d === 0 ? "E" : d > 0 ? "+" + d : "−" + Math.abs(d);
    var icon = ICONS[k] ? iconSvg(k) : "";
    return '<span class="sc-badge mk-' + k + '" data-kind="' + k + '" title="' + title + '" role="img" aria-label="' + title + '">' +
      icon + '<span class="sc-badge-num">' + score + "</span>" +
      (opts.vs ? '<span class="sc-badge-vs">' + vs + "</span>" : "") +
      "</span>";
  }

  function legendHtml() {
    var items = [
      ["ace", iconSvg("ace"), "1 · Hole in One"],
      ["snowman", iconSvg("snowman"), "8 · Snowman"],
      ["flag", iconSvg("flag"), "10+ · White Flag"],
      ["albatross", iconSvg("albatross"), "Albatross (−3)"],
      ["eagle", iconSvg("eagle"), "Eagle (−2)"],
      ["birdie", iconSvg("birdie"), "Birdie (−1)"],
      ["hockey", iconSvg("hockey"), "7 · Hockey Stick"],
      ["par", '<span class="lg-shape"></span>', "Par"],
      ["bogey", '<span class="lg-shape"></span>', "Bogey (+1)"],
      ["triple", iconSvg("triple"), "Triple+"],
      ["double", '<span class="lg-shape"></span>', "Double (+2)"]
    ];
    return '<div class="sc-legend" aria-label="Scorecard legend">' + items.map(function (it) {
      return '<span class="sc-legend-item"><span class="sc-badge mk-' + it[0] + ' lg-badge" aria-hidden="true">' + it[1] + "</span><span>" + it[2] + "</span></span>";
    }).join("") + "</div>";
  }

  /* ---------------- selects ---------------- */
  function scoreOptions(par, selected, compact) {
    var html = '<option value=""' + (selected == null ? " selected" : "") + ">—</option>";
    for (var n = 1; n <= MAX_SCORE; n++) {
      var label = String(n);
      if (!compact && par) {
        var d = n - par;
        label = n + (d === 0 ? " (Par)" : d > 0 ? " (+" + d + ")" : " (−" + Math.abs(d) + ")");
      }
      html += '<option value="' + n + '"' + (selected === n ? " selected" : "") + ">" + label + "</option>";
    }
    return html;
  }
  function puttsOptions(selected) {
    var html = '<option value=""' + (selected == null ? " selected" : "") + ">—</option>";
    for (var n = 0; n <= MAX_PUTTS; n++) html += '<option value="' + n + '"' + (selected === n ? " selected" : "") + ">" + n + "</option>";
    return html;
  }

  /* ---------------- history ---------------- */
  function snapshot(round, course, tee, yards) {
    var pars = numArr18(course.pars);
    var y = numArr18(yards || []);
    return sanitizeHistoryEntry({
      id: uid("r"),
      savedAt: new Date().toISOString(),
      date: round.date,
      courseId: course.id,
      courseName: course.name,
      tee: tee || round.tee,
      pars: pars,
      yards: y,
      totalYards: y.reduce(function (a, b) { return a + b; }, 0),
      trackPutts: round.trackPutts,
      players: round.players.map(function (p) { return { id: p.id, name: p.name, scores: p.scores.slice(), putts: p.putts.slice(), details: ensureDetails(p).map(function (d) { return d ? Object.assign({}, d) : null; }) }; })
    });
  }

  function fmtDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return iso || "";
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return months[Number(m[2]) - 1] + " " + Number(m[3]) + ", " + m[1];
  }

  function sideText(label, s) {
    if (!s.played) return label + " —";
    return label + " " + s.strokes + " (" + fmtVs(s.vsPar, s.played) + ")" + (s.played < (label === "Total" ? 18 : 9) ? " thru partial" : "");
  }

  function shareText(entry) {
    var lines = [];
    lines.push("Golf Game Plan — Scorecard");
    lines.push(entry.courseName + (entry.tee ? " · " + entry.tee + " Tees" : ""));
    lines.push(fmtDate(entry.date) + (entry.totalYards ? " · " + entry.totalYards.toLocaleString("en-US") + " yds" : ""));
    var thru = roundThru(entry);
    lines.push("Thru " + thru + " of 18");
    entry.players.forEach(function (p) {
      var t = playerTotals(p.scores, entry.pars, p.putts);
      lines.push("");
      lines.push(p.name + ": Out " + (t.out.played ? t.out.strokes + " (" + fmtVs(t.out.vsPar, t.out.played) + ")" : "—") +
        " · In " + (t.inn.played ? t.inn.strokes + " (" + fmtVs(t.inn.vsPar, t.inn.played) + ")" : "—") +
        " · Total " + (t.total.played ? t.total.strokes + " (" + fmtVs(t.total.vsPar, t.total.played) + ")" : "—") +
        (entry.trackPutts && t.total.puttsHoles ? " · Putts " + t.total.putts : ""));
      lines.push("  Front: " + p.scores.slice(0, 9).map(function (s) { return s == null ? "-" : s; }).join(" "));
      lines.push("  Back:  " + p.scores.slice(9).map(function (s) { return s == null ? "-" : s; }).join(" "));
      var st = computeRoundStats({ players: [p] }, { pars: entry.pars }, 0);
      if (st.trackedHoles) lines.push("  Stats: " + statsLine(st));
    });
    lines.push("");
    lines.push("Par:   " + entry.pars.slice(0, 9).join(" ") + " | " + entry.pars.slice(9).join(" "));
    return lines.join("\n");
  }

  var api = {
    KEYS: KEYS,
    MAX_PLAYERS: MAX_PLAYERS,
    MAX_SCORE: MAX_SCORE,
    MAX_PUTTS: MAX_PUTTS,
    todayISO: todayISO,
    newPlayer: newPlayer,
    newRound: newRound,
    sanitizeRound: sanitizeRound,
    sanitizeHistoryEntry: sanitizeHistoryEntry,
    loadRounds: loadRounds,
    saveRounds: saveRounds,
    loadHistory: loadHistory,
    saveHistory: saveHistory,
    cleanScore: cleanScore,
    cleanPutts: cleanPutts,
    playerTotals: playerTotals,
    roundThru: roundThru,
    roundHasScores: roundHasScores,
    fmtVs: fmtVs,
    classify: classify,
    KIND_LABEL: KIND_LABEL,
    badgeTitle: badgeTitle,
    badgeHtml: badgeHtml,
    iconSvg: iconSvg,
    legendHtml: legendHtml,
    scoreOptions: scoreOptions,
    puttsOptions: puttsOptions,
    snapshot: snapshot,
    shareText: shareText,
    fmtDate: fmtDate,
    MAX_HAZARD: MAX_HAZARD,
    calcPenaltyStrokes: calcPenaltyStrokes,
    calcFinalScore: calcFinalScore,
    computeRoundStats: computeRoundStats,
    statsLine: statsLine,
    sanitizeDetail: sanitizeDetail,
    detailTracked: detailTracked,
    detailTags: detailTags,
    getDetail: getDetail,
    ensureDetails: ensureDetails,
    applyDropdownScore: applyDropdownScore,
    applyModalScore: applyModalScore,
    clearHole: clearHole,
    loadObPref: loadObPref,
    saveObPref: saveObPref
  };
  root.GolfScorecard = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
