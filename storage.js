/* Golf Game Plan — localStorage persistence + default bag. */
(function (root) {
  "use strict";

  var PREFIX = "golfGamePlan.v1.";
  var KEYS = {
    bag: PREFIX + "bag",
    prefs: PREFIX + "prefs",
    overrides: PREFIX + "courseOverrides",
    custom: PREFIX + "customCourses",
    notes: PREFIX + "holeNotes"
  };

  var DEFAULT_CLUBS = [
    { id: "driver", name: "Driver", full: 230, punch: null, inBag: true, rangeNote: "220–240" },
    { id: "3w", name: "3W", full: 210, punch: null, inBag: true, rangeNote: "200–220" },
    { id: "7w", name: "7W", full: 190, punch: null, inBag: true, rangeNote: "" },
    { id: "9w", name: "9W", full: 175, punch: null, inBag: true, rangeNote: "170–180" },
    { id: "5i", name: "5i", full: 170, punch: null, inBag: true, rangeNote: "" },
    { id: "11w", name: "11W", full: 165, punch: null, inBag: true, rangeNote: "160–170" },
    { id: "6i", name: "6i", full: 160, punch: 150, inBag: true, rangeNote: "" },
    { id: "7i", name: "7i", full: 150, punch: 140, inBag: true, rangeNote: "" },
    { id: "8i", name: "8i", full: 140, punch: null, inBag: true, rangeNote: "" },
    { id: "9i", name: "9i", full: 130, punch: null, inBag: true, rangeNote: "" },
    { id: "pw", name: "PW", full: 120, punch: 100, inBag: true, rangeNote: "" },
    { id: "48", name: "48°", full: 110, punch: 90, inBag: true, rangeNote: "" },
    { id: "52", name: "52° Wedge", full: 100, punch: null, inBag: true, rangeNote: "" },
    { id: "56", name: "56°", full: 90, punch: 80, inBag: true, rangeNote: "" },
    { id: "60", name: "60°", full: 80, punch: 70, inBag: true, rangeNote: "" }
  ];

  function defaultBag() {
    return {
      playerName: "",
      setupDone: false,
      strikingClubId: "52",
      punchClubId: "pw",
      targetMin: 90,
      targetMax: 120,
      punchGap: 20,
      punchGapManual: false,
      clubs: JSON.parse(JSON.stringify(DEFAULT_CLUBS))
    };
  }

  function defaultPrefs() {
    return { courseId: "stone-creek", tee: "White", hole: 0, tab: "hole", condition: "calm", bannerDismissed: false, modalSeen: false };
  }

  var memory = {};
  function store() {
    try {
      var s = root.localStorage;
      var k = "__ggp_test__";
      s.setItem(k, "1"); s.removeItem(k);
      return s;
    } catch (e) { return null; }
  }

  function load(key, fallback) {
    var raw = null;
    var s = store();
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

  function remove(key) {
    delete memory[key];
    var s = store();
    try { if (s) s.removeItem(key); } catch (e) {}
  }

  function sanitizeBag(b) {
    var d = defaultBag();
    if (!b || typeof b !== "object") return d;
    var out = Object.assign(d, b);
    if (!Array.isArray(out.clubs) || !out.clubs.length) out.clubs = d.clubs;
    out.clubs = out.clubs.filter(function (c) { return c && c.name; }).map(function (c, i) {
      return {
        id: c.id ? String(c.id) : "club-" + i + "-" + Date.now().toString(36),
        name: String(c.name),
        full: isFinite(Number(c.full)) ? Number(c.full) : 0,
        punch: c.punch === null || c.punch === undefined || c.punch === "" || !isFinite(Number(c.punch)) ? null : Number(c.punch),
        inBag: c.inBag !== false,
        rangeNote: c.rangeNote ? String(c.rangeNote) : ""
      };
    });
    out.targetMin = isFinite(Number(out.targetMin)) ? Number(out.targetMin) : 90;
    out.targetMax = isFinite(Number(out.targetMax)) ? Number(out.targetMax) : 120;
    if (out.targetMax < out.targetMin) { var t = out.targetMax; out.targetMax = out.targetMin; out.targetMin = t; }
    out.punchGap = isFinite(Number(out.punchGap)) ? Number(out.punchGap) : 20;
    out.playerName = out.playerName ? String(out.playerName) : "";
    return out;
  }

  var api = {
    KEYS: KEYS,
    DEFAULT_CLUBS: DEFAULT_CLUBS,
    defaultBag: defaultBag,
    defaultPrefs: defaultPrefs,
    sanitizeBag: sanitizeBag,
    loadBag: function () { return sanitizeBag(load(KEYS.bag, null)); },
    saveBag: function (b) { return save(KEYS.bag, b); },
    loadPrefs: function () { return Object.assign(defaultPrefs(), load(KEYS.prefs, {}) || {}); },
    savePrefs: function (p) { return save(KEYS.prefs, p); },
    loadOverrides: function () { var o = load(KEYS.overrides, {}); return o && typeof o === "object" ? o : {}; },
    saveOverrides: function (o) { return save(KEYS.overrides, o); },
    loadCustom: function () { var c = load(KEYS.custom, []); return Array.isArray(c) ? c : []; },
    saveCustom: function (c) { return save(KEYS.custom, c); },
    loadNotes: function () { var n = load(KEYS.notes, {}); return n && typeof n === "object" ? n : {}; },
    saveNotes: function (n) { return save(KEYS.notes, n); },
    hasBag: function () { return load(KEYS.bag, null) != null; },
    clearAll: function () { Object.keys(KEYS).forEach(function (k) { remove(KEYS[k]); }); }
  };
  root.GolfStorage = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
