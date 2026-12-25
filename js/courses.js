/* Golf Game Plan — default course data.
 * The first five courses are copied verbatim from John's original
 * "Personal Game Plan – Multi Course.html". Kinderlou Forest is added as #6.
 * Works as a classic browser script (window.GolfCourses) and in Node (module.exports).
 */
(function (root) {
  "use strict";

  var DEFAULT_COURSES = [
    {
      id: "stone-creek",
      name: "Stone Creek",
      location: "Valdosta, GA",
      tees: {
        White: [295,318,408,276,164,451,332,93,391,286,319,429,325,468,140,357,131,366],
        Blue: [326,334,558,298,179,487,354,114,412,308,354,455,344,493,160,398,139,398],
        Gold: [367,351,571,351,203,516,373,137,434,362,403,496,380,523,180,432,159,414]
      },
      pars: [4,4,5,4,3,5,4,3,4,4,4,5,4,5,3,4,3,4],
      names: ["JT’s Cattle Gate","Hanging Oaks","Cole’s Chute","Over the Pines","Cypress Target","Bombs Away","Aryana’s Alley","Thee Stone Creek","Southern Charm","Lindsey’s Launch","Keith’s Magnolia Shade","Cypress Pass","Lucky Lyle’s 13","Kyle’s Katch","Lou Lou’s Lily Pad","Tuscany’s Trail","St. Simons","Homeward Bound"]
    },
    {
      id: "quitman-cc",
      name: "Quitman CC",
      location: "Quitman, GA",
      tees: {
        White: [315,481,143,168,446,266,333,111,275,355,159,332,519,493,325,407,341,282],
        Black: [318,516,157,198,469,290,346,121,299,376,176,358,534,508,352,419,353,297],
        Yellow: [288,446,127,126,419,256,265,95,253,327,140,308,454,420,315,359,304,254]
      },
      pars: [4,5,3,3,5,4,4,3,4,4,3,4,5,5,4,4,4,4],
      names: ["","","","","","","","","","","","","","","","","",""]
    },
    {
      id: "moody-quiet-pines",
      name: "Moody Quiet Pines",
      location: "Moody AFB, GA",
      tees: {
        White: [524,130,421,372,479,341,369,215,365,498,155,353,342,511,381,328,191,407],
        Blue: [534,137,465,385,490,352,380,233,372,507,162,359,355,526,388,337,199,419]
      },
      pars: [5,3,4,4,5,4,4,3,4,5,3,4,4,5,4,4,3,4],
      names: ["","","","","","","","","","","","","","","","","",""]
    },
    {
      id: "francis-lake",
      name: "Francis Lake",
      location: "Lake Park, GA",
      tees: {
        White: [336,503,112,141,431,302,166,499,325,333,360,464,190,308,375,360,124,460],
        Blue: [346,523,119,179,458,316,176,511,347,353,379,481,205,324,391,381,137,484],
        Gold: [356,543,126,188,482,343,204,523,396,373,398,498,220,340,420,402,158,508]
      },
      pars: [4,5,3,3,5,4,3,5,4,4,4,5,3,4,4,4,3,5],
      names: ["","","","","","","","","","","","","","","","","",""],
      courseNote: "Holes 4 & 5 are Par 3/5 here; some older scorecards list Par 4/4—edit any hole anytime."
    },
    {
      id: "circlestone-adel",
      name: "Circlestone (Adel)",
      location: "Adel, GA",
      tees: {
        White: [330,130,382,425,305,321,307,132,480,478,127,353,345,298,467,326,99,325],
        Blue: [356,184,374,473,353,338,350,162,506,495,144,374,374,316,498,337,151,335]
      },
      pars: [4,3,4,5,4,4,4,3,5,5,3,4,4,4,5,4,3,4],
      names: ["","","","","","","","","","","","","","","","","",""]
    },
    {
      id: "kinderlou-forest",
      name: "Kinderlou Forest",
      location: "Valdosta, GA — 4005 Bear Lake Rd",
      tees: {
        White: [330,510,350,504,110,352,266,138,371, 336,476,358,363,463,151,363,146,394],
        Blue: [350,519,390,591,142,365,306,148,403, 359,512,378,401,492,180,395,164,384],
        Gold: [290,466,303,456,99,320,242,116,291, 320,449,320,331,414,106,339,122,352],
        Green: [378,579,466,643,172,403,324,187,455, 431,535,442,433,545,209,434,197,458]
      },
      teeInfo: {
        Blue: { rating: 71.2, slope: 127 }
      },
      pars: [4,5,4,5,3,4,4,3,4, 4,5,4,4,5,3,4,3,4],
      hcp: [9,11,3,1,13,5,17,15,7, 10,16,8,2,18,14,6,12,4],
      names: ["","","","","","","","","","","","","","","","","",""],
      sourceNote: "Public scorecard data — verify on course"
    },
    {
      id: "rocky-bayou",
      name: "Rocky Bayou CC",
      location: "Niceville, FL — 600 Golf Course Dr",
      region: "Emerald Coast, FL",
      tees: {
        White: [337,344,478,140,326,339,438,144,364, 265,360,141,503,351,158,378,466,371],
        Black: [368,405,539,192,365,410,480,189,422, 348,422,187,544,423,219,447,511,430],
        Blue: [351,375,509,158,348,373,462,167,388, 315,398,169,523,386,194,411,483,398],
        Gold: [330,307,444,132,261,335,432,139,325, 241,316,132,443,318,148,346,429,343],
        Red: [290,302,417,85,259,300,396,113,302, 208,311,98,399,302,110,341,422,278],
        Teal: [240,260,340,85,259,230,330,113,230, 170,250,98,325,240,110,265,350,240]
      },
      teeInfo: {
        Black: { rating: 73.0, slope: 133 },
        Blue: { rating: 70.8, slope: 128 },
        White: { rating: 67.8, slope: 119 },
        Gold: { rating: 65.6, slope: 114 },
        Red: { rating: 63.6, slope: 100 },
        Teal: { rating: 60.3, slope: 95 }
      },
      pars: [4,4,5,3,4,4,5,3,4, 4,4,3,5,4,3,4,5,4],
      hcp: [11,5,13,9,3,7,17,15,1, 14,10,18,6,2,8,4,16,12],
      names: ["","","","","","","","","","","","","","","","","",""],
      sourceNote: "Public scorecard data — verify on course"
    },
    {
      id: "shalimar-pointe",
      name: "Shalimar Pointe",
      location: "Shalimar, FL — 302 Country Club Rd",
      region: "Emerald Coast, FL",
      tees: {
        White: [496,348,316,417,411,169,339,154,479, 359,121,354,526,301,321,186,412,478],
        Black: [529,366,333,457,479,197,367,191,511, 401,148,382,562,326,363,221,455,530],
        Blue: [521,359,327,442,430,186,356,177,498, 372,138,371,547,316,335,204,438,510],
        Green: [438,323,295,349,374,133,313,128,468, 330,99,330,459,279,302,170,381,452],
        Gold: [429,313,282,340,318,128,303,121,350, 323,86,319,445,269,293,162,363,438]
      },
      teeInfo: {
        Black: { rating: 73.5, slope: 135 },
        Blue: { rating: 71.9, slope: 132 },
        White: { rating: 70.7, slope: 128 },
        Green: { rating: 68.3, slope: 120 },
        Gold: { rating: 66.8, slope: 117 }
      },
      pars: [5,4,4,4,4,3,4,3,5, 4,3,4,5,4,4,3,4,5],
      hcp: [5,11,7,1,3,17,9,15,13, 6,18,10,4,16,14,12,2,8],
      names: ["","","","","","","","","","","","","","","","","",""],
      sourceNote: "Public scorecard data — verify on course"
    },
    {
      id: "blackwater-crestview",
      name: "Blackwater Golf Club",
      selectorName: "Blackwater",
      location: "Crestview, FL — 4927 Antioch Rd",
      region: "Emerald Coast, FL",
      tees: {
        White: [320,346,485,138,351,510,330,151,330, 333,475,340,151,323,389,163,430,354],
        Blue: [341,376,526,156,378,543,382,175,371, 361,519,380,178,356,413,190,462,376],
        Gold: [306,304,462,122,308,452,306,142,301, 302,400,290,114,278,338,146,405,272],
        Red: [296,290,449,114,300,442,264,122,288, 270,393,255,107,260,327,105,369,265]
      },
      teeInfo: {
        Blue: { rating: 71.1, slope: 134 },
        White: { rating: 68.7, slope: 128 },
        Gold: { rating: 65.3, slope: 114 },
        Red: { rating: 63.9, slope: 108 }
      },
      pars: [4,4,5,3,4,5,4,3,4, 4,5,4,3,4,4,3,5,4],
      hcp: [10,12,2,18,8,6,4,14,16, 11,3,13,17,7,1,9,15,5],
      names: ["","","","","","","","","","","","","","","","","",""],
      courseNote: "Formerly Foxwood Country Club; renovated and reopened as Blackwater Golf Club (official ribbon cutting October 2022).",
      sourceNote: "Public scorecard data — verify on course"
    },
    {
      id: "gator-lakes",
      name: "Gator Lakes Golf Course",
      selectorName: "Gator Lakes",
      location: "Hurlburt Field, FL — 403 Walkup Way",
      region: "Emerald Coast, FL",
      tees: {
        White: [358,148,478,330,499,374,172,344,374, 500,377,358,326,143,356,506,160,360],
        Blue: [396,179,510,378,564,407,200,374,399, 543,433,401,367,184,394,533,175,402],
        Gold: [305,127,420,251,417,308,120,274,294, 399,303,299,288,128,323,429,107,295],
        Red: [290,114,385,238,392,275,98,258,277, 373,292,270,248,98,286,387,93,278]
      },
      teeInfo: {
        Blue: { rating: 73.3, slope: 136 },
        White: { rating: 69.8, slope: 129 },
        Gold: { rating: 64.9, slope: 111 },
        Red: { rating: 63.0, slope: 107 }
      },
      pars: [4,3,5,4,5,4,3,4,4, 5,4,4,4,3,4,5,3,4],
      hcp: [7,13,1,11,9,3,17,15,5, 10,2,4,16,14,12,8,18,6],
      names: ["","","","","","","","","","","","","","","","","",""],
      sourceNote: "Public scorecard data — verify on course"
    },
    {
      id: "jefferson-cc",
      name: "Jefferson Country Club",
      selectorName: "Jefferson CC",
      location: "Monticello, FL — 748 Boston Hwy",
      region: "Monticello / Big Bend, FL",
      tagline: 'Home of David "Big Daddy" Jackson!',
      tees: {
        Blue: [364,358,159,330,490,382,524,144,357, 409,345,147,306,509,380,512,178,369],
        Gold: [292,262,140,321,393,255,398,135,304, 292,345,137,289,484,365,475,158,304],
        Red: [289,252,127,284,387,355,392,126,301, 289,252,145,284,387,252,392,158,301]
      },
      teeInfo: {
        Blue: { rating: 70.1, slope: 136 },
        Gold: { rating: 65.6, slope: 122 },
        Red: { rating: 63.9, slope: 118 }
      },
      pars: [4,4,3,4,5,4,5,3,4, 4,4,3,4,5,4,5,3,4],
      hcp: [12,14,8,16,10,2,6,18,4, 7,15,11,17,3,9,13,5,1],
      names: ["","","","","","","","","","","","","","","","","",""],
      courseNote: "9-hole split-tee layout played as 18: holes 10–18 replay the same nine holes from the split tees, so their yardages differ from holes 1–9.",
      sourceNote: "Public scorecard data — verify on course"
    }
  ];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function sum(a, from, to) {
    var s = 0;
    for (var i = from; i < to; i++) s += Number(a[i]) || 0;
    return s;
  }

  function teeTotals(yards) {
    return { out: sum(yards, 0, 9), inn: sum(yards, 9, 18), total: sum(yards, 0, 18) };
  }

  function parTotals(pars) {
    return { out: sum(pars, 0, 9), inn: sum(pars, 9, 18), total: sum(pars, 0, 18) };
  }

  function slugify(name) {
    return String(name || "course").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "course";
  }

  /* ---------- CSV ---------- */

  var SAMPLE_CSV = [
    "hole,par,name,White,Blue,Gold",
    "1,4,,330,350,290",
    "2,5,,510,519,466",
    "3,4,,350,390,303",
    "4,5,,504,591,456",
    "5,3,,110,142,99",
    "6,4,,352,365,320",
    "7,4,,266,306,242",
    "8,3,,138,148,116",
    "9,4,,371,403,291",
    "10,4,,336,359,320",
    "11,5,,476,512,449",
    "12,4,,358,378,320",
    "13,4,,363,401,331",
    "14,5,,463,492,414",
    "15,3,,151,180,106",
    "16,4,,363,395,339",
    "17,3,,146,164,122",
    "18,4,,394,384,352"
  ].join("\n") + "\n";

  function splitCsvLine(line) {
    var out = [], cur = "", inQ = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (inQ) {
        if (ch === '"') {
          if (line[i + 1] === '"') { cur += '"'; i++; }
          else inQ = false;
        } else cur += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === "," || ch === ";" || ch === "\t") { out.push(cur.trim()); cur = ""; }
        else cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  function toInt(v) {
    if (v == null) return NaN;
    var s = String(v).replace(/[^0-9.\-]/g, "");
    if (!s) return NaN;
    return Math.round(parseFloat(s));
  }

  /**
   * Parse a scorecard CSV.
   * Expected columns: hole,par,name,<Tee1>,<Tee2>,...  (name optional)
   * Also accepts a transposed layout (rows = Hole / Par / Name / tee names, columns = holes).
   * Returns { course, warnings } or throws Error with a readable message.
   */
  function parseCourseCsv(text, fallbackName) {
    if (typeof text !== "string") throw new Error("No CSV text found.");
    text = text.replace(/^\uFEFF/, "");
    var lines = text.split(/\r\n|\n|\r/).filter(function (l) { return l.trim() !== ""; });
    if (lines.length < 2) throw new Error("CSV needs a header row and hole rows.");
    var rows = lines.map(splitCsvLine);
    var warnings = [];

    // Optional "course,Name" / "location,Place" metadata lines before the header.
    var meta = {};
    while (rows.length && /^(course|course name|name of course|location)$/i.test(rows[0][0] || "") && rows[0].length <= 3) {
      meta[rows[0][0].toLowerCase().indexOf("location") === 0 ? "location" : "name"] = rows[0][1] || "";
      rows.shift();
    }
    if (!rows.length) throw new Error("CSV has no scorecard rows.");

    var header = rows[0].map(function (h) { return h.trim(); });
    var lower = header.map(function (h) { return h.toLowerCase(); });

    // Transposed? First cell "hole" and the rest of the header are hole numbers 1..18.
    var transposed = /^hole/.test(lower[0]) && header.length >= 10 && header.slice(1).filter(function (h) { return /^\d+$/.test(h); }).length >= 9;
    if (transposed) {
      var cols = header.slice(1).map(function (h) { return parseInt(h, 10); });
      var t = [["hole", "par", "name"]];
      var teeRows = [];
      for (var r = 1; r < rows.length; r++) {
        var label = (rows[r][0] || "").trim();
        if (!label) continue;
        if (/^par/i.test(label)) t[0].splice(1, 1, "par"), teeRows.push({ kind: "par", vals: rows[r].slice(1) });
        else if (/^(hole )?name/i.test(label)) teeRows.push({ kind: "name", vals: rows[r].slice(1) });
        else if (/^(hcp|handicap|hdcp|si)$/i.test(label)) teeRows.push({ kind: "hcp", vals: rows[r].slice(1) });
        else if (/^(out|in|tot|total)/i.test(label)) continue;
        else if (/^hole/i.test(label)) continue;
        else teeRows.push({ kind: "tee", label: label.replace(/\s*(tees?|yards?|yds?)\s*$/i, "") || label, vals: rows[r].slice(1) });
      }
      var teeLabels = teeRows.filter(function (x) { return x.kind === "tee"; });
      var newRows = [t[0].concat(teeLabels.map(function (x) { return x.label; }))];
      cols.forEach(function (holeNo, ci) {
        var row = [String(holeNo)];
        var parRow = teeRows.filter(function (x) { return x.kind === "par"; })[0];
        var nameRow = teeRows.filter(function (x) { return x.kind === "name"; })[0];
        row.push(parRow ? parRow.vals[ci] || "" : "");
        row.push(nameRow ? nameRow.vals[ci] || "" : "");
        teeLabels.forEach(function (x) { row.push(x.vals[ci] || ""); });
        newRows.push(row);
      });
      rows = newRows;
      header = rows[0];
      lower = header.map(function (h) { return h.toLowerCase(); });
    }

    var holeIdx = lower.findIndex(function (h) { return /^hole/.test(h) || h === "#" || h === "no" || h === "no."; });
    var parIdx = lower.findIndex(function (h) { return /^par/.test(h); });
    var nameIdx = lower.findIndex(function (h, i) { return i !== holeIdx && /(name|hole name)/.test(h); });
    var hcpIdx = lower.findIndex(function (h) { return /^(hcp|handicap|hdcp|si|stroke)/.test(h); });
    if (holeIdx === -1) holeIdx = 0;
    if (parIdx === -1) throw new Error("CSV header must include a \"par\" column. Expected: hole,par,name,White,Blue,Gold");

    var teeCols = [];
    header.forEach(function (h, i) {
      if (i === holeIdx || i === parIdx || i === nameIdx || i === hcpIdx) return;
      if (!h) return;
      if (/^(out|in|total|tot|yards|handicap|notes?)$/i.test(h)) return;
      teeCols.push({ idx: i, label: h.replace(/\s*(tees?|yards?|yds?)\s*$/i, "").trim() || h });
    });
    if (!teeCols.length) throw new Error("CSV needs at least one tee column (for example White, Blue, Gold).");

    var pars = [], names = [], hcp = [], tees = {};
    teeCols.forEach(function (t) { tees[t.label] = []; });
    var count = 0;
    for (var ri = 1; ri < rows.length; ri++) {
      var row = rows[ri];
      var holeNo = toInt(row[holeIdx]);
      if (!isFinite(holeNo) || holeNo < 1 || holeNo > 18) continue; // skip Out/In/Total rows
      var par = toInt(row[parIdx]);
      if (!isFinite(par) || par < 3 || par > 6) throw new Error("Hole " + holeNo + " has an invalid par value: \"" + (row[parIdx] || "") + "\".");
      pars[holeNo - 1] = par;
      names[holeNo - 1] = nameIdx >= 0 ? (row[nameIdx] || "") : "";
      if (hcpIdx >= 0) hcp[holeNo - 1] = toInt(row[hcpIdx]);
      teeCols.forEach(function (t) {
        var y = toInt(row[t.idx]);
        tees[t.label][holeNo - 1] = isFinite(y) ? y : 0;
      });
      count++;
    }
    if (count < 9) throw new Error("Only found " + count + " hole rows. Expected 18 (9 minimum).");
    var n = count >= 18 ? 18 : 9;
    if (count < 18) warnings.push("Only " + count + " holes found; missing holes were filled with par 4 / 0 yards.");
    function fill(arr, def) {
      var out = [];
      for (var i = 0; i < 18; i++) out.push(i < n && arr[i] != null && arr[i] !== "" ? arr[i] : (i < n && typeof def !== "string" ? def : (typeof def === "string" ? "" : def)));
      return out;
    }
    var course = {
      id: "",
      name: meta.name || fallbackName || "Imported Course",
      location: meta.location || "",
      pars: fill(pars, 4),
      names: fill(names, ""),
      tees: {},
      custom: true
    };
    Object.keys(tees).forEach(function (k) { course.tees[k] = fill(tees[k], 0); });
    if (hcpIdx >= 0) course.hcp = fill(hcp, 0);
    course.id = "custom-" + slugify(course.name) + "-" + Date.now().toString(36);
    return { course: course, warnings: warnings };
  }

  /* ---------- JSON ---------- */

  function normalizeCourse(obj, idx) {
    if (!obj || typeof obj !== "object") throw new Error("Course entry is not an object.");
    var name = obj.name || obj.course || obj.title;
    if (!name) throw new Error("Course is missing a \"name\".");
    var tees = obj.tees || obj.yardages || obj.yards;
    if (!tees || typeof tees !== "object") throw new Error("Course \"" + name + "\" is missing \"tees\".");
    var cleanTees = {};
    Object.keys(tees).forEach(function (t) {
      var arr = tees[t];
      if (arr && !Array.isArray(arr) && Array.isArray(arr.yards)) arr = arr.yards;
      if (!Array.isArray(arr)) throw new Error("Tee \"" + t + "\" of \"" + name + "\" must be a list of yardages.");
      var ys = arr.slice(0, 18).map(function (v) { var n = toInt(v); return isFinite(n) ? n : 0; });
      while (ys.length < 18) ys.push(0);
      cleanTees[t] = ys;
    });
    if (!Object.keys(cleanTees).length) throw new Error("Course \"" + name + "\" has no tee boxes.");
    var pars = Array.isArray(obj.pars) ? obj.pars : Array.isArray(obj.par) ? obj.par : null;
    if (!pars && Array.isArray(obj.holes)) pars = obj.holes.map(function (h) { return h.par; });
    if (!pars) throw new Error("Course \"" + name + "\" is missing \"pars\".");
    pars = pars.slice(0, 18).map(function (v) { var n = toInt(v); return isFinite(n) && n >= 3 && n <= 6 ? n : 4; });
    while (pars.length < 18) pars.push(4);
    var names = Array.isArray(obj.names) ? obj.names.slice(0, 18).map(function (s) { return s == null ? "" : String(s); }) : [];
    while (names.length < 18) names.push("");
    var c = {
      id: obj.id ? String(obj.id) : "custom-" + slugify(name) + "-" + Date.now().toString(36) + (idx || ""),
      name: String(name),
      location: obj.location ? String(obj.location) : "",
      pars: pars,
      names: names,
      tees: cleanTees,
      custom: true
    };
    if (Array.isArray(obj.hcp)) c.hcp = obj.hcp.slice(0, 18).map(toInt);
    if (obj.teeInfo && typeof obj.teeInfo === "object") c.teeInfo = clone(obj.teeInfo);
    if (obj.courseNote) c.courseNote = String(obj.courseNote);
    if (obj.sourceNote) c.sourceNote = String(obj.sourceNote);
    return c;
  }

  /**
   * Parse JSON text. Detects:
   *  - full backup { app:"golf-game-plan", bag, courses:{custom, overrides}, notes, prefs }
   *  - a single course { name, pars, tees }
   *  - an array of courses, a map of courses { "Stone Creek": {...} }, or { courses: [...] }
   * Returns { type: "backup"|"courses", ... }
   */
  function parseJsonImport(text) {
    var data;
    try { data = JSON.parse(String(text).replace(/^\uFEFF/, "")); }
    catch (e) { throw new Error("That file is not valid JSON (" + e.message + ")."); }
    if (data && typeof data === "object" && !Array.isArray(data) &&
        (data.app === "golf-game-plan" || data.backup === true || (data.bag && (data.courses || data.notes)))) {
      return { type: "backup", backup: data };
    }
    var list = [];
    if (Array.isArray(data)) list = data;
    else if (data && Array.isArray(data.courses)) list = data.courses;
    else if (data && data.courses && typeof data.courses === "object") {
      Object.keys(data.courses).forEach(function (k) {
        var c = data.courses[k];
        if (c && typeof c === "object" && !c.name) c = Object.assign({ name: k }, c);
        list.push(c);
      });
    } else if (data && data.course && typeof data.course === "object") list = [data.course];
    else if (data && typeof data === "object" && (data.tees || data.yardages)) list = [data];
    else if (data && typeof data === "object") {
      var keys = Object.keys(data);
      var looksLikeMap = keys.length && keys.every(function (k) { return data[k] && typeof data[k] === "object" && (data[k].tees || data[k].yardages); });
      if (looksLikeMap) keys.forEach(function (k) { list.push(Object.assign({ name: data[k].name || k }, data[k])); });
    }
    if (!list.length) throw new Error("No course found in that JSON. Expected { name, pars, tees: { White: [...] } } or a full backup file.");
    return { type: "courses", courses: list.map(normalizeCourse) };
  }

  var api = {
    DEFAULT_COURSES: DEFAULT_COURSES,
    SAMPLE_CSV: SAMPLE_CSV,
    clone: clone,
    teeTotals: teeTotals,
    parTotals: parTotals,
    slugify: slugify,
    splitCsvLine: splitCsvLine,
    parseCourseCsv: parseCourseCsv,
    parseJsonImport: parseJsonImport,
    normalizeCourse: normalizeCourse
  };
  root.GolfCourses = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
