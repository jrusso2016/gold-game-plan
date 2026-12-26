/**
 * Community courses: find golf courses anywhere, and share scorecards golfers have checked.
 *
 *   GET  /api/nearby-courses?lat=&lon=&radiusMiles=   or ?q=city or ZIP     (public)
 *   GET  /api/courses?q=name                                                (public)
 *   GET  /api/courses/:id                                                   (public)
 *   POST /api/courses                                                       (crew passcode)
 *
 * Scorecards are only ever what a golfer read off a card and confirmed. Nothing here
 * fills in a par or yardage: an incomplete card is refused.
 */
import OSM from "../js/osm.js";

const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "golf-course-finder/1.0";
const DAY = 86400;

export async function nearbyCourses(env, ctx, url, h) {
  const radius = Math.min(OSM.MAX_RADIUS, Math.max(1, Number(url.searchParams.get("radiusMiles")) || 25));
  const q = h.cleanText(url.searchParams.get("q"), 80);
  let place;
  if (q) {
    place = await geocode(q, ctx, h);
    if (!place) throw h.httpError(404, "Couldn't find that place. Try a city and state, or a ZIP code.");
  } else {
    const lat = coord(url.searchParams.get("lat"), 90);
    const lon = coord(url.searchParams.get("lon"), 180);
    if (lat == null || lon == null) throw h.httpError(400, "Send lat and lon, or q with a city or ZIP code.");
    place = { lat, lon, label: "your location" };
  }

  const tried = [];
  const [map, community] = await Promise.all([
    // The app asks for the saved map first, then tries the map from the phone itself.
    mapCourses(place.lat, place.lon, radius, ctx, tried, url.searchParams.get("map") === "saved"),
    communityNear(env, place.lat, place.lon, radius),
  ]);
  return h.json({
    ok: true,
    place,
    radiusMiles: radius,
    mapAvailable: map !== null,
    mapRefusals: tried,
    courses: OSM.merge(map || [], community, place.lat, place.lon, radius),
    community,
  });
}

function coord(value, max) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && Math.abs(n) <= max ? n : null;
}

async function cached(key, ctx, days, load) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const req = new Request("https://golf-cache.internal/" + key);
  if (cache) {
    const hit = await cache.match(req);
    if (hit) return hit.json();
  }
  const value = await load();
  if (cache && value !== null) {
    const res = new Response(JSON.stringify(value), {
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=" + days * DAY },
    });
    ctx.waitUntil(cache.put(req, res));
  }
  return value;
}

/** Real courses from OpenStreetMap, or null when no map server answers. Location is rounded before it is sent. */
function mapCourses(lat, lon, radius, ctx, tried, savedOnly) {
  const la = Math.round(lat * 100) / 100;
  const lo = Math.round(lon * 100) / 100;
  return cached(`map-v1?${la},${lo},${radius}`, ctx, 7, async () => {
    if (savedOnly) return null;
    const started = Date.now();
    const body = "data=" + encodeURIComponent(OSM.overpassQuery(la, lo, radius + 1));
    // These free servers turn away busy moments, so go round twice. If all refuse, the phone asks them itself.
    for (const [turn, endpoint] of [...OSM.ENDPOINTS, ...OSM.ENDPOINTS].entries()) {
      if (turn === OSM.ENDPOINTS.length) {
        if (Date.now() - started > 8000) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          body,
          headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": USER_AGENT },
          signal: AbortSignal.timeout(9000),
        });
        if (!res.ok) { tried.push(res.status); continue; }
        const data = await res.json();
        // Overpass reports its own timeouts inside a 200 answer.
        if (data.remark && !(data.elements || []).length) { tried.push("timeout"); continue; }
        return OSM.parseOverpass(data);
      } catch (err) { tried.push(err.name); }
    }
    return null;
  });
}

function geocode(q, ctx, h) {
  return cached("place-v1?" + encodeURIComponent(q.toLowerCase()), ctx, 30, async () => {
    const params = new URLSearchParams({ format: "jsonv2", limit: "1", q });
    if (/^\d{5}(-\d{4})?$/.test(q)) params.set("countrycodes", "us");
    let list;
    try {
      const res = await fetch(NOMINATIM + "?" + params, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json", "Accept-Language": "en" },
        signal: AbortSignal.timeout(9000),
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      list = await res.json();
    } catch (_) {
      throw h.httpError(502, "The place search is busy. Try again in a minute, or use your location.");
    }
    if (!Array.isArray(list) || !list.length) return null;
    return { lat: Number(list[0].lat), lon: Number(list[0].lon), label: String(list[0].display_name || q).slice(0, 120) };
  });
}

async function communityNear(env, lat, lon, radius) {
  if (!env.DB) return [];
  const dLat = radius / 69;
  const dLon = Math.min(180, radius / (69 * Math.max(0.05, Math.cos(lat * Math.PI / 180))));
  try {
    const { results } = await env.DB.prepare(
      `SELECT id, name, city, region, country, lat, lon, osm_ref, json_extract(scorecard_json, '$.approxLocation') AS approx
       FROM community_courses WHERE lat BETWEEN ? AND ? AND lon BETWEEN ? AND ? LIMIT 300`
    ).bind(lat - dLat, lat + dLat, lon - dLon, lon + dLon).all();
    return (results || []).map(summary);
  } catch (_) {
    return []; // The map results are still useful on their own.
  }
}

function summary(row) {
  return {
    id: row.id, name: row.name, city: row.city, region: row.region, country: row.country,
    lat: row.lat, lon: row.lon, osmRef: row.osm_ref, approx: Boolean(row.approx),
  };
}

export async function searchCourses(env, url, h) {
  h.requireDb(env);
  const key = OSM.nameKey(h.cleanText(url.searchParams.get("q"), 80));
  if (key.length < 3) throw h.httpError(400, "Type at least 3 letters of the course name.");
  const { results } = await env.DB.prepare(
    `SELECT id, name, city, region, country, lat, lon, osm_ref, json_extract(scorecard_json, '$.approxLocation') AS approx
     FROM community_courses WHERE instr(name_key, ?) > 0 ORDER BY name LIMIT 30`
  ).bind(key).all();
  return h.json({ ok: true, courses: (results || []).map(summary) });
}

export async function getCourse(env, id, h) {
  h.requireDb(env);
  const row = await env.DB.prepare("SELECT * FROM community_courses WHERE id = ?").bind(String(id).slice(0, 80)).first();
  if (!row) return h.json({ ok: false, error: "That scorecard isn't saved here." }, 404);
  return h.json({ ok: true, course: fullCourse(row) });
}

function fullCourse(row) {
  let card = {};
  try { card = JSON.parse(row.scorecard_json); } catch (_) { /* handled by the empty card below */ }
  return {
    ...summary({ ...row, approx: card.approxLocation }),
    pars: card.pars || [], handicaps: card.handicaps || [], tees: card.tees || [],
    source: row.source, submittedBy: row.submitted_by, updatedAt: row.updated_at,
  };
}

/** Check a scorecard a golfer confirmed. Throws a plain-words error when anything is missing. */
export function cleanScorecard(body, h) {
  const pars = h.normalizeHoleList(body.pars, 3, 6);
  const missing = holesMissing(pars);
  if (missing.length) throw h.httpError(400, "Par is missing for hole " + missing.join(", ") + ".");

  const tees = h.normalizeTees(body.tees).filter((t) => t.yardages.some((y) => y != null));
  if (!tees.length) throw h.httpError(400, "Add the yardages for at least one tee.");
  const seen = new Set();
  for (const tee of tees) {
    tee.name = h.cleanText(tee.name, 30);
    if (!tee.name) throw h.httpError(400, "Give every tee a name.");
    if (seen.has(tee.name.toLowerCase())) throw h.httpError(400, "Two tees are both named " + tee.name + ".");
    seen.add(tee.name.toLowerCase());
    tee.yardages = tee.yardages.map((y) => (y == null ? null : Math.round(y)));
    const gaps = holesMissing(tee.yardages);
    if (gaps.length) throw h.httpError(400, tee.name + " tees are missing yards for hole " + gaps.join(", ") + ".");
    if (!(tee.rating >= 20 && tee.rating <= 90)) tee.rating = null;
    if (!(tee.slope >= 55 && tee.slope <= 155)) tee.slope = null;
  }
  return { pars, handicaps: h.normalizeHoleList(body.handicaps, 1, 18), tees };
}

function holesMissing(list) {
  return list.map((v, i) => (v == null ? i + 1 : 0)).filter(Boolean);
}

export async function saveCourse(request, env, ctx, h) {
  h.requireDb(env);
  const body = await h.readJson(request, 60_000);
  if (!body || typeof body !== "object") throw h.httpError(400, "Send a JSON scorecard.");
  const name = h.cleanText(body.name, 120);
  if (!name) throw h.httpError(400, "The course needs a name.");
  const city = h.cleanText(body.city, 80);
  const region = h.cleanText(body.region, 80);
  const country = h.cleanText(body.country, 80);
  const osmRef = /^(node|way|relation)\/\d{1,15}$/.test(body.osmRef || "") ? body.osmRef : null;
  const card = cleanScorecard(body, h);

  let lat = coord(body.lat, 90);
  let lon = coord(body.lon, 180);
  if (lat == null || lon == null) {
    lat = lon = null;
    if (!city) throw h.httpError(400, "Add the city so other golfers can find this course.");
    const place = await geocode([city, region, country].filter(Boolean).join(", "), ctx, h).catch(() => null);
    if (place) { lat = place.lat; lon = place.lon; card.approxLocation = true; }
  }

  const nameKey = OSM.nameKey(name);
  const existing = await findExisting(env, { osmRef, nameKey, city, lat, lon });
  if (existing && body.replaceId !== existing.id) {
    return h.json({
      ok: false, code: "exists",
      error: "Someone already saved a scorecard for this course.",
      course: fullCourse(existing),
    }, 409);
  }

  const submittedBy = h.cleanText(body.submittedBy, 40);
  if (existing) {
    // Tees from the earlier card that this one doesn't list are kept.
    const old = fullCourse(existing);
    const names = new Set(card.tees.map((t) => t.name.toLowerCase()));
    const samePars = JSON.stringify(old.pars) === JSON.stringify(card.pars);
    if (samePars) card.tees.push(...old.tees.filter((t) => !names.has(String(t.name).toLowerCase())).slice(0, 12 - card.tees.length));
    if (card.approxLocation && !old.approx && old.lat != null) { lat = old.lat; lon = old.lon; delete card.approxLocation; }
    await env.DB.prepare(
      `UPDATE community_courses SET name = ?, name_key = ?, city = COALESCE(?, city), region = COALESCE(?, region),
         country = COALESCE(?, country), lat = COALESCE(?, lat), lon = COALESCE(?, lon), osm_ref = COALESCE(osm_ref, ?),
         scorecard_json = ?, submitted_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
    ).bind(name, nameKey, city, region, country, lat, lon, osmRef, JSON.stringify(card), submittedBy, existing.id).run();
    return savedResponse(env, existing.id, 200, h);
  }

  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "course";
  const id = "cc-" + slug + "-" + crypto.randomUUID().slice(0, 8);
  await env.DB.prepare(
    `INSERT INTO community_courses (id, name, name_key, city, region, country, lat, lon, osm_ref, scorecard_json, source, submitted_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'user-entered', ?)`
  ).bind(id, name, nameKey, city, region, country, lat, lon, osmRef, JSON.stringify(card), submittedBy).run();
  return savedResponse(env, id, 201, h);
}

async function savedResponse(env, id, status, h) {
  const row = await env.DB.prepare("SELECT * FROM community_courses WHERE id = ?").bind(id).first();
  return h.json({ ok: true, id, course: fullCourse(row) }, status);
}

async function findExisting(env, { osmRef, nameKey, city, lat, lon }) {
  if (osmRef) {
    const row = await env.DB.prepare("SELECT * FROM community_courses WHERE osm_ref = ?").bind(osmRef).first();
    if (row) return row;
  }
  const { results } = await env.DB.prepare("SELECT * FROM community_courses WHERE name_key = ? LIMIT 50").bind(nameKey).all();
  return (results || []).find((row) => {
    if (osmRef && row.osm_ref) return false; // Two different places on the map.
    if (city && row.city && city.toLowerCase() === row.city.toLowerCase()) return true;
    return lat != null && row.lat != null && OSM.milesBetween(lat, lon, row.lat, row.lon) < 10;
  }) || null;
}
