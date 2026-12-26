/* Golf Game Plan — golf course map search helpers.
 * Shared by the browser (window.GolfOSM) and the Cloudflare Worker (module.exports).
 * OpenStreetMap gives real course names and locations. It does not give scorecards.
 */
(function (root) {
  "use strict";

  var ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter"
  ];
  var MAX_RADIUS = 50;
  var MAX_RESULTS = 80;

  function milesBetween(lat1, lon1, lat2, lon2) {
    var toRad = Math.PI / 180;
    var dLat = (lat2 - lat1) * toRad, dLon = (lon2 - lon1) * toRad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * 3958.7613 * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  function round1(n) { return Math.round(n * 10) / 10; }

  function overpassQuery(lat, lon, radiusMiles) {
    var meters = Math.round(Math.min(MAX_RADIUS + 1, Math.max(1, radiusMiles)) * 1609.344);
    return '[out:json][timeout:15];nwr["leisure"="golf_course"](around:' + meters + "," +
      lat.toFixed(3) + "," + lon.toFixed(3) + ");out center tags;";
  }

  /* Compare names without the words every course shares: "Stone Creek Golf Club" and "Stone Creek" both give "stonecreek". */
  function nameKey(name) {
    var s = String(name == null ? "" : name).toLowerCase();
    try { s = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {}
    s = s.replace(/\([^)]*\)/g, " ").replace(/&/g, " ").replace(/['’]/g, "");
    var words = s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    var kept = words.filter(function (w) { return !/^(golf|club|course|links|country|cc|gc|gcc|the|and|at|of|resort)$/.test(w); });
    return (kept.length ? kept : words).join("").slice(0, 120);
  }
  function sameName(a, b) {
    var x = nameKey(a), y = nameKey(b);
    if (!x || !y) return false;
    if (x === y) return true;
    var small = x.length < y.length ? x : y, big = x.length < y.length ? y : x;
    return small.length >= 6 && big.indexOf(small) >= 0;
  }

  /* Overpass JSON -> [{osmRef,name,lat,lon,city,region,country,holes}] */
  function parseOverpass(json) {
    var out = [];
    ((json && json.elements) || []).forEach(function (e) {
      var t = e.tags || {};
      if (t.leisure !== "golf_course") return;
      var name = t.name || t["name:en"];
      if (!name) return;
      if (/disc_golf/.test(t.sport || "") || t.golf === "driving_range" || /disc golf|driving range|mini(ature)?[ -]?golf/i.test(name)) return;
      var lat = e.lat != null ? e.lat : e.center && e.center.lat;
      var lon = e.lon != null ? e.lon : e.center && e.center.lon;
      if (lat == null || lon == null) return;
      // The same course is sometimes drawn twice (a point and an outline).
      var dup = out.some(function (o) { return nameKey(o.name) === nameKey(name) && milesBetween(o.lat, o.lon, lat, lon) < 1.5; });
      if (dup) return;
      out.push({
        osmRef: e.type + "/" + e.id,
        name: String(name).slice(0, 120),
        lat: lat, lon: lon,
        city: t["addr:city"] || "", region: t["addr:state"] || "", country: t["addr:country"] || "",
        holes: /^\d{1,2}$/.test(t.holes || "") ? Number(t.holes) : null
      });
    });
    return out;
  }

  /* Combine map results with scorecards golfers saved. Community rows carry {id,name,lat,lon,osmRef,approx}. */
  function merge(osm, community, lat, lon, radiusMiles) {
    var out = [];
    (osm || []).forEach(function (o) {
      var mi = milesBetween(lat, lon, o.lat, o.lon);
      if (mi > radiusMiles) return;
      out.push(Object.assign({}, o, { miles: round1(mi), scorecardId: null, approx: false }));
    });
    (community || []).forEach(function (c) {
      var hit = out.filter(function (o) {
        if (c.osmRef && o.osmRef === c.osmRef) return true;
        return !c.osmRef && !o.scorecardId && sameName(o.name, c.name) && milesBetween(o.lat, o.lon, c.lat, c.lon) < (c.approx ? 15 : 2);
      })[0];
      if (hit) { hit.scorecardId = c.id; hit.holes = hit.holes || null; return; }
      var mi = milesBetween(lat, lon, c.lat, c.lon);
      if (mi > radiusMiles) return;
      out.push({
        osmRef: c.osmRef || null, name: c.name, lat: c.lat, lon: c.lon,
        city: c.city || "", region: c.region || "", country: c.country || "", holes: null,
        miles: round1(mi), scorecardId: c.id, approx: !!c.approx
      });
    });
    out.sort(function (a, b) { return a.miles - b.miles; });
    return out.slice(0, MAX_RESULTS);
  }

  var api = {
    ENDPOINTS: ENDPOINTS, MAX_RADIUS: MAX_RADIUS,
    milesBetween: milesBetween, overpassQuery: overpassQuery, parseOverpass: parseOverpass,
    nameKey: nameKey, sameName: sameName, merge: merge
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GolfOSM = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
