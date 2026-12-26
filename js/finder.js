/* Golf Game Plan — "Find a course": search by phone location, city or ZIP, and open a shared scorecard. */
(function () {
  "use strict";
  var Cloud = window.GolfCloud, OSM = window.GolfOSM, App = window.GolfApp;
  var esc = Cloud.esc;

  // Town centers for the built-in courses. Only used to avoid matching a same-named course in another state.
  var TOWNS = {
    "stone-creek": [30.833, -83.279], "kinderlou-forest": [30.833, -83.279], "quitman-cc": [30.785, -83.560],
    "moody-quiet-pines": [30.968, -83.193], "francis-lake": [30.685, -83.187], "circlestone-adel": [31.137, -83.424],
    "rocky-bayou": [30.517, -86.482], "shalimar-pointe": [30.446, -86.583], "blackwater-crestview": [30.762, -86.571],
    "gator-lakes": [30.420, -86.690], "jefferson-cc": [30.545, -83.870]
  };
  var TOWN_RADIUS = 15;

  var state = { q: "", radius: 25, busy: false, msg: "", results: null, place: null, mapDown: false };
  var hosts = [];

  function builtinNear(c) {
    return App.courses().filter(function (b) {
      var t = b.builtin && TOWNS[b.id];
      return t && OSM.sameName(b.name, c.name) && OSM.milesBetween(t[0], t[1], c.lat, c.lon) < TOWN_RADIUS;
    })[0] || null;
  }

  /* Mark courses already in the app, and add built-in ones the map missed. */
  function withBuiltins(courses, place, radius) {
    var used = {};
    var out = courses.map(function (c) {
      var b = builtinNear(c);
      if (!b || used[b.id]) return c;
      used[b.id] = true;
      return Object.assign({}, c, { name: b.name, localId: b.id });
    });
    App.courses().forEach(function (b) {
      var t = b.builtin && TOWNS[b.id];
      if (!t || used[b.id]) return;
      var mi = OSM.milesBetween(place.lat, place.lon, t[0], t[1]);
      if (mi <= radius) out.push({ name: b.name, city: String(b.location || "").split(" — ")[0], region: "", country: "", lat: t[0], lon: t[1], miles: Math.round(mi), approx: true, localId: b.id });
    });
    return out.sort(function (a, b) { return a.miles - b.miles; });
  }

  /* Ask OpenStreetMap from the phone. The free map servers often turn away busy cloud servers, but answer a phone.
   * Each server gets a 4 second head start on the next. The first good answer wins; null if none answer. */
  function mapFromPhone(place, radius) {
    var body = "data=" + encodeURIComponent(OSM.overpassQuery(place.lat, place.lon, radius));
    return new Promise(function (resolve) {
      var next = 0, open = 0, done = false, timer = null;
      function finish(v) { if (!done) { done = true; clearTimeout(timer); resolve(v); } }
      function start() {
        clearTimeout(timer);
        if (done || next >= OSM.ENDPOINTS.length) return;
        var url = OSM.ENDPOINTS[next++];
        var ctrl = new AbortController();
        var stop = setTimeout(function () { ctrl.abort(); }, 16000);
        open++;
        timer = setTimeout(start, 4000);
        fetch(url, { method: "POST", body: body, headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: ctrl.signal })
          .then(function (r) { if (!r.ok) throw new Error("busy"); return r.json(); })
          .then(function (data) {
            if (data.remark && !(data.elements || []).length) throw new Error("busy");
            finish(OSM.parseOverpass(data));
          })
          .catch(function () {
            open--;
            if (next < OSM.ENDPOINTS.length) start();
            else if (!open) finish(null);
          })
          .finally(function () { clearTimeout(stop); });
      }
      start();
    });
  }

  function search(params) {
    if (state.busy) return;
    state.busy = true; state.results = null; state.msg = "Looking for golf courses…"; draw();
    var radius = state.radius;
    // First: the place, saved scorecards, and the map if it was looked up here lately. Then the map from the phone, then from the site.
    var query = "nearby-courses?" + new URLSearchParams(Object.assign({ radiusMiles: radius }, params));
    Cloud.api(query + "&map=saved", { timeout: 20000 })
      .then(function (r) {
        if (r.mapAvailable) return r;
        return mapFromPhone(r.place, radius).then(function (map) {
          if (!map) return Cloud.api(query, { timeout: 45000 }).catch(function () { return r; });
          return Object.assign({}, r, { mapAvailable: true, courses: OSM.merge(map, r.community, r.place.lat, r.place.lon, radius) });
        });
      })
      .then(function (r) {
        state.place = r.place;
        state.mapDown = !r.mapAvailable;
        state.results = withBuiltins(r.courses, r.place, radius);
        state.msg = "";
      })
      .catch(function (err) { state.msg = err.message; })
      .then(function () { state.busy = false; draw(); });
  }

  function locate() {
    if (!navigator.geolocation) { state.msg = "This browser can't share a location. Type a city or ZIP instead."; draw(); return; }
    state.busy = true; state.results = null; state.msg = "Getting your location…"; draw();
    navigator.geolocation.getCurrentPosition(function (pos) {
      state.busy = false;
      search({ lat: pos.coords.latitude.toFixed(3), lon: pos.coords.longitude.toFixed(3) });
    }, function (err) {
      state.busy = false;
      state.msg = err && err.code === 1
        ? "Location is turned off for this site. Type a city or ZIP instead."
        : "Couldn't get your location. Type a city or ZIP instead.";
      draw();
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
  }

  /* A shared scorecard -> the app's own course format. */
  function toLocalCourse(c) {
    var tees = {}, info = {};
    c.tees.forEach(function (t) {
      tees[t.name] = t.yardages.slice();
      if (t.rating != null && t.slope != null) info[t.name] = { rating: Number(t.rating), slope: Number(t.slope) };
    });
    var out = {
      id: c.id, name: c.name,
      location: [c.city, c.region, c.country].filter(Boolean).join(", "),
      pars: c.pars.slice(), names: new Array(18).fill(""), tees: tees, custom: true,
      sourceNote: "User-entered scorecard. Check it against the card at the course."
    };
    if ((c.handicaps || []).some(function (h) { return h != null; })) out.hcp = c.handicaps.slice();
    if (Object.keys(info).length) out.teeInfo = info;
    return out;
  }

  function openShared(id) {
    return Cloud.api("courses/" + encodeURIComponent(id)).then(function (r) {
      App.putCourse(toLocalCourse(r.course));
      App.openCourse(r.course.id);
    });
  }

  function placeText(c) { return [c.city, c.region].filter(Boolean).join(", "); }

  function resultHtml(c, i) {
    var local = c.localId || (c.scorecardId && App.courses().some(function (x) { return x.id === c.scorecardId; }) ? c.scorecardId : null);
    var tag = c.localId ? "In the app" : c.scorecardId ? "Scorecard ready" : "No scorecard yet";
    var where = placeText(c);
    var btn = local ? '<button type="button" class="btn btn-primary btn-sm" data-find="open" data-i="' + i + '">Open</button>'
      : c.scorecardId ? '<button type="button" class="btn btn-primary btn-sm" data-find="shared" data-i="' + i + '">Open</button>'
      : '<button type="button" class="btn btn-secondary btn-sm" data-find="scan" data-i="' + i + '">Add card</button>';
    return '<li class="find-row"><div class="find-text"><strong>' + esc(c.name) + "</strong>" +
      '<span class="muted small">' + (c.approx ? (c.miles < 3 ? "Close by" : "About " + Math.round(c.miles) + " mi") : esc(c.miles) + " mi") + (where ? " · " + esc(where) : "") + (c.holes ? " · " + esc(c.holes) + " holes" : "") + "</span>" +
      '<span class="find-tag' + (c.localId || c.scorecardId ? " find-tag-on" : "") + '">' + tag + "</span></div>" + btn + "</li>";
  }

  function resultsHtml() {
    var r = state.results;
    if (!r) return "";
    var head = '<p class="find-near">' + (r.length ? r.length + (r.length === 1 ? " course" : " courses") + " within " + state.radius + " miles of " + esc(state.place.label)
      : "No golf courses found within " + state.radius + " miles of " + esc(state.place.label) + ". Try a bigger distance.") + "</p>";
    return head +
      (state.mapDown ? '<p class="muted small">The course map is busy, so this list only shows courses with a scorecard. Try again in a minute.</p>' : "") +
      '<ul class="find-list">' + r.map(resultHtml).join("") + "</ul>" +
      '<p class="muted small">Locations © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>. Scorecards are entered by golfers.</p>';
  }

  function html() {
    var dis = state.busy ? " disabled" : "";
    return '<div class="card find-card">' +
      '<button type="button" class="btn btn-primary btn-block" data-find="gps"' + dis + ">Find courses near me</button>" +
      '<form class="find-form"><label class="field"><span>Or search a city or ZIP code</span><input type="search" name="q" maxlength="80" autocomplete="off" enterkeyhint="search" placeholder="Macon, GA" value="' + esc(state.q) + '"></label>' +
      '<label class="field find-radius"><span>Within</span><select name="radius">' + [10, 25, 50].map(function (n) {
        return '<option value="' + n + '"' + (n === state.radius ? " selected" : "") + ">" + n + " mi</option>";
      }).join("") + "</select></label>" +
      '<button type="submit" class="btn btn-secondary"' + dis + ">Search</button></form>" +
      '<p class="msg" role="status">' + esc(state.msg) + "</p>" +
      resultsHtml() +
      '<button type="button" class="btn btn-outline btn-block" data-find="scan-new">Scan or type in a scorecard</button>' +
    "</div>";
  }

  function draw() {
    hosts = hosts.filter(function (h) { return document.contains(h); });
    hosts.forEach(function (h) { h.innerHTML = html(); });
  }

  function onClick(e) {
    var b = e.target.closest("[data-find]");
    if (!b) return;
    var a = b.dataset.find;
    var c = b.dataset.i != null && state.results ? state.results[Number(b.dataset.i)] : null;
    if (a === "gps") locate();
    else if (a === "open") App.openCourse(c.localId || c.scorecardId);
    else if (a === "shared") {
      b.disabled = true;
      openShared(c.scorecardId).catch(function (err) { state.msg = err.message; draw(); });
    } else if (a === "scan") window.GolfScan.open(c);
    else if (a === "scan-new") window.GolfScan.open(null);
  }

  function mount(host) {
    if (!host || !Cloud.available()) return;
    if (hosts.indexOf(host) < 0) {
      hosts.push(host);
      host.addEventListener("click", onClick);
      host.addEventListener("submit", function (e) {
        e.preventDefault();
        var f = e.target;
        state.q = f.q.value.trim();
        state.radius = Number(f.radius.value);
        if (!state.q) { state.msg = "Type a city or ZIP code first."; draw(); return; }
        f.q.blur();
        search({ q: state.q });
      });
      host.addEventListener("change", function (e) { if (e.target.name === "radius") state.radius = Number(e.target.value); });
      host.addEventListener("input", function (e) { if (e.target.name === "q") state.q = e.target.value; });
    }
    host.innerHTML = html();
  }

  /* A link like #course=cc-… sent to a friend opens the shared scorecard on their phone too. */
  function openLinkedCourse() {
    var m = /^#course=(cc-[a-z0-9-]+)$/.exec(location.hash);
    if (!m || !Cloud.available() || App.courses().some(function (c) { return c.id === m[1]; })) return;
    openShared(m[1]).catch(function (err) { state.msg = err.message; draw(); });
  }

  window.GolfFinder = {
    mount: mount, toLocalCourse: toLocalCourse,
    /* After a card is saved, show it as ready in the current results. */
    markSaved: function (course) {
      (state.results || []).forEach(function (r) { if (r.osmRef && r.osmRef === course.osmRef) r.scorecardId = course.id; });
      draw();
    }
  };

  mount(document.getElementById("landFinder"));
  mount(document.getElementById("coursesFinder"));
  openLinkedCourse();
  window.addEventListener("hashchange", openLinkedCourse);
})();
