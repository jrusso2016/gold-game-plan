/**
 * Golf Game Plan — Cloudflare Worker API (cf-v2)
 *
 * Static files (index.html, styles.css, js/*, assets/*) are served by Cloudflare
 * before this script runs, unless the path does not match a file.
 * This script handles /api/* and falls back to env.ASSETS for anything else.
 *
 * Bindings (wrangler.jsonc):
 *   env.ASSETS          static site
 *   env.AI              Workers AI
 *   env.DB              D1
 *   env.CREW_PASSCODE   secret set in the dashboard (not in git)
 *
 * Public routes: /api/health, GET /api/nearby-courses, GET /api/courses.
 * Everything else needs the X-Crew-Passcode header.
 */
import { getCourse, nearbyCourses, saveCourse, searchCourses } from "./community.js";

const VERSION = "cf-v2";

// Text + vision. Llama 4 Scout is multimodal and its docs do not require the
// one-time "agree" license call that Llama 3.2 11B Vision requires.
const TEXT_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
const VISION_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
// Base64 audio in, transcript out. Older @cf/openai/whisper wants an array of bytes,
// which is expensive on the Workers Free 10 ms CPU limit.
const SPEECH_MODEL = "@cf/openai/whisper-large-v3-turbo";

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_JSON_BYTES = 1_000_000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const MAX_PAYLOAD_CHARS = 400_000;

const TEE_SHOTS = ["fairway", "green", "left", "right"];

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS" && path.startsWith("/api/")) {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (path === "/api/health" && request.method === "GET") {
      return json({
        ok: true,
        ai: Boolean(env.AI),
        db: Boolean(env.DB),
        passcodeSet: Boolean(env.CREW_PASSCODE),
        version: VERSION,
      });
    }

    if (path === "/api" || path.startsWith("/api/")) {
      try {
        const open = await routePublic(request, env, ctx, url, path);
        if (open) return open;
        const denied = await guard(request, env);
        if (denied) return denied;
        return await routeApi(request, env, ctx, url, path);
      } catch (err) {
        const message = err && err.expose ? err.message : "Something went wrong handling that request.";
        const status = err && err.status ? err.status : 500;
        return json({ ok: false, error: message }, status);
      }
    }

    if (env.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not found", { status: 404 });
  },
};

/** Finding courses and reading shared scorecards works for every golfer, without the passcode. */
async function routePublic(request, env, ctx, url, path) {
  if (request.method !== "GET") return null;
  if (path === "/api/nearby-courses") return nearbyCourses(env, ctx, url, helpers);
  if (path === "/api/courses") return searchCourses(env, url, helpers);
  const course = path.match(/^\/api\/courses\/([^/]+)$/);
  if (course) return getCourse(env, decodePart(course[1]), helpers);
  return null;
}

function decodePart(value) {
  try { return decodeURIComponent(value); } catch (_) { throw httpError(400, "That address is not valid."); }
}

async function routeApi(request, env, ctx, url, path) {
  const method = request.method;

  if (path === "/api/courses" && method === "POST") return saveCourse(request, env, ctx, helpers);

  if (path === "/api/recap" && method === "POST") return handleRecap(request, env);
  if (path === "/api/voice-score" && method === "POST") return handleVoiceScore(request, env, url);
  if (path === "/api/scan-card" && method === "POST") return handleScanCard(request, env);
  if (path === "/api/shot-advice" && method === "POST") return handleShotAdvice(request, env);

  if (path === "/api/rounds" && method === "GET") return listRounds(env, url);
  if (path === "/api/rounds" && method === "POST") return saveRound(request, env);
  const roundDel = path.match(/^\/api\/rounds\/([^/]+)$/);
  if (roundDel && method === "DELETE") return deleteRound(env, url, decodePart(roundDel[1]));

  if (path === "/api/live-rounds" && method === "POST") return createLiveRound(request, env);
  const live = path.match(/^\/api\/live-rounds\/([^/]+)$/);
  if (live && method === "GET") return getLiveRound(env, decodePart(live[1]));
  if (live && method === "PUT") return putLiveRound(request, env, decodePart(live[1]));
  const entry = path.match(/^\/api\/live-rounds\/([^/]+)\/entries$/);
  if (entry && method === "POST") return putLiveEntry(request, env, decodePart(entry[1]));

  return json({ ok: false, error: "Unknown API route." }, 404);
}

/* ---------------- auth ---------------- */

async function guard(request, env) {
  const expected = typeof env.CREW_PASSCODE === "string" ? env.CREW_PASSCODE : "";
  if (!expected) {
    return json({
      ok: false,
      error: "Crew passcode is not set yet. Add the CREW_PASSCODE secret before using the API.",
    }, 503);
  }
  const given = request.headers.get("X-Crew-Passcode") || "";
  if (!(await safeEqual(given, expected))) {
    return json({ ok: false, error: "Wrong or missing crew passcode." }, 401);
  }
  return null;
}

async function safeEqual(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(String(a))),
    crypto.subtle.digest("SHA-256", enc.encode(String(b))),
  ]);
  const aa = new Uint8Array(ha);
  const bb = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < aa.length; i++) diff |= aa[i] ^ bb[i];
  return diff === 0;
}

/* ---------------- AI helpers ---------------- */

function aiText(result) {
  if (result == null) return "";
  if (typeof result === "string") return result;
  if (typeof result.response === "string") return result.response;
  if (result.response && typeof result.response === "object") return JSON.stringify(result.response);
  if (Array.isArray(result.choices) && result.choices[0]) {
    const msg = result.choices[0].message || result.choices[0];
    if (typeof msg.content === "string") return msg.content;
  }
  if (typeof result.text === "string") return result.text;
  return "";
}

function parseModelJson(result) {
  if (result && typeof result.response === "object" && result.response !== null) return result.response;
  const text = aiText(result).trim();
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1] : text;
  try {
    return JSON.parse(candidate);
  } catch (_) {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try { return JSON.parse(candidate.slice(start, end + 1)); } catch (_) { return null; }
    }
    return null;
  }
}

/** Run a model and turn Cloudflare's own failures into plain words. */
async function runModel(env, model, input) {
  if (!env.AI) throw httpError(503, "Workers AI is not connected to this Worker.");
  try {
    return await env.AI.run(model, input);
  } catch (err) {
    const text = String((err && err.message) || err);
    console.error("AI call failed", model, text);
    if (/4006|neuron|daily free/i.test(text)) {
      throw httpError(429, "Today's free AI allowance is used up. It resets at midnight UTC. You can still type everything in.");
    }
    throw httpError(502, "The AI helper didn't answer. Try again in a moment.");
  }
}

async function runText(env, system, user, maxTokens) {
  const result = await runModel(env, TEXT_MODEL, {
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    max_tokens: maxTokens || 500,
    temperature: 0.2,
  });
  return result;
}

function transcriptOf(result) {
  if (!result) return "";
  if (typeof result.text === "string" && result.text.trim()) return result.text.trim();
  if (result.transcription_info && typeof result.transcription_info.text === "string") {
    return result.transcription_info.text.trim();
  }
  return "";
}

/* ---------------- routes: AI ---------------- */

async function handleRecap(request, env) {
  const body = await readJson(request);
  if (!body || typeof body !== "object") throw httpError(400, "Send a JSON round summary.");
  const result = await runText(
    env,
    "You are a practical golf caddie. Write 3 or 4 short sentences. Use only the stats provided. Do not invent holes, clubs, or numbers that are not in the data. Be honest and specific about where strokes were lost and one thing to do next round.",
    "Round summary JSON:\n" + JSON.stringify({
      courseName: body.courseName ?? null,
      tee: body.tee ?? null,
      parTotal: body.parTotal ?? null,
      scoreTotal: body.scoreTotal ?? null,
      stats: body.stats ?? null,
      holes: body.holes ?? null,
    }),
    350,
  );
  const recap = aiText(result).trim();
  if (!recap) throw httpError(502, "The recap model returned an empty answer.");
  return json({ ok: true, recap });
}

async function handleShotAdvice(request, env) {
  const body = await readJson(request);
  if (!body || typeof body !== "object") throw httpError(400, "Send a JSON shot question.");
  const distance = Number(body.distanceYards);
  if (!Number.isFinite(distance) || distance <= 0 || distance > 700) {
    throw httpError(400, "distanceYards must be a number between 1 and 700.");
  }
  const clubs = Array.isArray(body.clubs) ? body.clubs : [];
  if (!clubs.length) throw httpError(400, "Include the saved clubs array so advice uses your bag only.");

  const result = await runText(
    env,
    [
      "You are a golf caddie.",
      "Recommend one shot using ONLY the clubs and distances in the user's saved bag.",
      "Never invent a club or a yardage that is not in that bag.",
      "Prefer leaving a 90 to 120 yard approach when the hole plan calls for that window, unless the question says otherwise.",
      "shotType must be \"full\" or \"punch\".",
      "Reply with JSON only, no markdown:",
      '{"recommendation":"short sentence","club":"club name from the bag","shotType":"full","reason":"one or two sentences"}',
    ].join(" "),
    JSON.stringify({
      distanceYards: distance,
      par: body.par ?? null,
      lie: body.lie ?? null,
      wind: body.wind ?? null,
      elevation: body.elevation ?? null,
      obstacles: body.obstacles ?? null,
      targetWindow: body.targetWindow ?? { min: 90, max: 120 },
      clubs,
    }),
    300,
  );

  const parsed = parseModelJson(result) || {};
  const clubNames = clubs.map((c) => String((c && (c.name || c.club)) || "")).filter(Boolean);
  let club = typeof parsed.club === "string" ? parsed.club.trim() : "";
  if (club && clubNames.length && !clubNames.some((n) => n.toLowerCase() === club.toLowerCase())) {
    const loose = clubNames.find((n) => club.toLowerCase().includes(n.toLowerCase()) || n.toLowerCase().includes(club.toLowerCase()));
    club = loose || "";
  }
  const shotType = parsed.shotType === "punch" ? "punch" : "full";
  const recommendation = typeof parsed.recommendation === "string" && parsed.recommendation.trim()
    ? parsed.recommendation.trim()
    : aiText(result).trim();
  if (!recommendation) throw httpError(502, "The shot helper returned an empty answer.");
  return json({
    ok: true,
    recommendation,
    club: club || null,
    shotType,
    reason: typeof parsed.reason === "string" ? parsed.reason.trim() : "",
  });
}

async function handleVoiceScore(request, env, url) {
  if (!env.AI) throw httpError(503, "Workers AI is not connected to this Worker.");
  const audio = await readAudio(request, url);
  if (!audio.bytes.length) throw httpError(400, "No audio was included.");
  if (audio.bytes.length > MAX_AUDIO_BYTES) throw httpError(413, "Audio is too large. Keep the clip under 8 MB.");

  const speech = await runModel(env, SPEECH_MODEL, {
    audio: bytesToBase64(audio.bytes),
    task: "transcribe",
    language: "en",
  });
  const transcript = transcriptOf(speech);
  if (!transcript) {
    return json({
      ok: true,
      transcript: "",
      hole: audio.hole,
      baseScore: null,
      putts: null,
      teeShot: null,
      sand: null,
      water: null,
      ob: null,
      note: "No speech was recognized.",
    });
  }

  const parsedResult = await runText(
    env,
    [
      "Extract golf score details from a spoken note.",
      "Return JSON only, no markdown.",
      "Fields: hole (1-18 or null), baseScore (strokes before water/OB penalties, or null), putts (0-9 or null),",
      'teeShot ("fairway", "green", "left", "right", or null), sand (count or null), water (count or null), ob (count or null).',
      "Use null when the speaker did not say that detail. Do not guess.",
      "Map \"missed left\" to left, \"missed right\" to right, \"fairway\" or \"FW\" to fairway, \"green\" on a par 3 tee shot to green.",
    ].join(" "),
    JSON.stringify({ transcript, holeHint: audio.hole, parHint: audio.par }),
    250,
  );
  const parsed = parseModelJson(parsedResult) || {};
  const hole = clampInt(parsed.hole, 1, 18) ?? audio.hole;
  return json({
    ok: true,
    transcript,
    hole,
    baseScore: clampInt(parsed.baseScore, 1, 20),
    putts: clampInt(parsed.putts, 0, 9),
    teeShot: TEE_SHOTS.includes(parsed.teeShot) ? parsed.teeShot : null,
    sand: clampInt(parsed.sand, 0, 9),
    water: clampInt(parsed.water, 0, 9),
    ob: clampInt(parsed.ob, 0, 9),
  });
}

async function handleScanCard(request, env) {
  if (!env.AI) throw httpError(503, "Workers AI is not connected to this Worker.");
  const body = await readJson(request, MAX_IMAGE_BYTES * 2);
  if (!body || typeof body.imageBase64 !== "string" || !body.imageBase64.trim()) {
    throw httpError(400, "Send JSON with imageBase64.");
  }
  let raw = body.imageBase64.trim();
  let mime = typeof body.mimeType === "string" && body.mimeType ? body.mimeType : "image/jpeg";
  const dataUri = raw.match(/^data:([^;]+);base64,(.+)$/i);
  if (dataUri) {
    mime = dataUri[1];
    raw = dataUri[2];
  }
  raw = raw.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) throw httpError(400, "imageBase64 is not valid base64.");
  const bytes = Math.floor(raw.length * 3 / 4) - (raw.endsWith("==") ? 2 : raw.endsWith("=") ? 1 : 0);
  if (bytes > MAX_IMAGE_BYTES) throw httpError(413, "Image is larger than 4 MB.");
  if (!/^image\/(jpeg|jpg|png|webp|gif)$/i.test(mime)) throw httpError(400, "mimeType must be a JPEG, PNG, WEBP, or GIF image.");

  const result = await runModel(env, VISION_MODEL, {
    messages: [
      {
        role: "system",
        content: [
          "You read golf scorecard photos.",
          "Return JSON only, no markdown.",
          "Shape: {\"courseName\": string|null, \"tees\": [{\"name\": string, \"yardages\": (number|null)[18], \"rating\": number|null, \"slope\": number|null}], \"pars\": (number|null)[18], \"handicaps\": (number|null)[18], \"notes\": string|null}.",
          "Use null for any cell you cannot read. Never invent yardages, pars, handicaps, ratings, or slopes.",
          "Read each tee row across holes 1 to 18 in order. Skip the OUT, IN, TOTAL and INITIAL columns, they are not holes.",
          "If the card has fewer or more than 18 holes, still use nulls for missing holes and mention that in notes.",
        ].join(" "),
      },
      {
        role: "user",
        content: [
          { type: "text", text: "Read this scorecard. Return the JSON described above." },
          { type: "image_url", image_url: { url: "data:" + mime + ";base64," + raw } },
        ],
      },
    ],
    max_tokens: 3000,
    temperature: 0,
  });

  const parsed = parseModelJson(result);
  if (!parsed || typeof parsed !== "object") throw httpError(502, "Could not read a scorecard from that photo.");
  return json({
    ok: true,
    courseName: typeof parsed.courseName === "string" ? parsed.courseName : null,
    tees: normalizeTees(parsed.tees),
    pars: normalizeHoleList(parsed.pars, 3, 6),
    handicaps: normalizeHoleList(parsed.handicaps, 1, 18),
    notes: typeof parsed.notes === "string" ? parsed.notes : null,
  });
}

/* ---------------- routes: D1 rounds ---------------- */

function requireDb(env) {
  if (!env.DB) throw httpError(503, "The D1 database is not connected to this Worker.");
}

function playerKeyOf(value) {
  const s = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!s) return "default";
  if (!/^[a-z0-9_-]{1,40}$/.test(s)) throw httpError(400, "playerKey may only use letters, numbers, _ or -.");
  return s;
}

async function listRounds(env, url) {
  requireDb(env);
  const playerKey = playerKeyOf(url.searchParams.get("playerKey"));
  const { results } = await env.DB.prepare(
    "SELECT id, player_key, course_id, course_name, tee, played_date, payload_json, created_at, updated_at FROM rounds WHERE player_key = ? ORDER BY played_date DESC, updated_at DESC LIMIT 200"
  ).bind(playerKey).all();
  return json({ ok: true, playerKey, rounds: (results || []).map(rowToRound) });
}

async function saveRound(request, env) {
  requireDb(env);
  const body = await readJson(request);
  if (!body || typeof body !== "object") throw httpError(400, "Send a JSON round.");
  const courseId = cleanText(body.courseId || body.course_id, 80);
  const courseName = cleanText(body.courseName || body.course_name, 120);
  if (!courseId || !courseName) throw httpError(400, "courseId and courseName are required.");
  const playerKey = playerKeyOf(body.playerKey || body.player_key);
  const id = cleanText(body.id, 80) || crypto.randomUUID();
  const tee = cleanText(body.tee, 40);
  const playedDate = cleanText(body.playedDate || body.played_date, 32);
  const payload = body.payload !== undefined ? body.payload : body;
  const payloadJson = JSON.stringify(payload);
  if (payloadJson.length > MAX_PAYLOAD_CHARS) throw httpError(413, "That round is too large to store.");

  const existing = await env.DB.prepare("SELECT id, player_key FROM rounds WHERE id = ?").bind(id).first();
  if (existing && existing.player_key !== playerKey) {
    throw httpError(409, "That round id belongs to a different playerKey.");
  }

  await env.DB.prepare(
    `INSERT INTO rounds (id, player_key, course_id, course_name, tee, played_date, payload_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT(id) DO UPDATE SET
       player_key = excluded.player_key,
       course_id = excluded.course_id,
       course_name = excluded.course_name,
       tee = excluded.tee,
       played_date = excluded.played_date,
       payload_json = excluded.payload_json,
       updated_at = CURRENT_TIMESTAMP`
  ).bind(id, playerKey, courseId, courseName, tee, playedDate, payloadJson).run();

  return json({ ok: true, id, playerKey });
}

async function deleteRound(env, url, id) {
  requireDb(env);
  if (!id || id.length > 80) throw httpError(400, "Missing round id.");
  const playerKey = playerKeyOf(url.searchParams.get("playerKey"));
  const result = await env.DB.prepare("DELETE FROM rounds WHERE id = ? AND player_key = ?").bind(id, playerKey).run();
  const changes = result && result.meta ? result.meta.changes : 0;
  if (!changes) return json({ ok: false, error: "Round not found for that playerKey." }, 404);
  return json({ ok: true, id, playerKey });
}

/* ---------------- routes: live rooms ---------------- */

async function createLiveRound(request, env) {
  requireDb(env);
  const body = await readJson(request);
  if (!body || typeof body !== "object") throw httpError(400, "Send a JSON live round.");
  const courseId = cleanText(body.courseId || body.course_id, 80);
  if (!courseId) throw httpError(400, "courseId is required.");
  const tee = cleanText(body.tee, 40);
  const payload = body.payload !== undefined ? body.payload : body;
  const payloadJson = JSON.stringify(payload);
  if (payloadJson.length > MAX_PAYLOAD_CHARS) throw httpError(413, "That live round is too large to store.");

  let code = "";
  for (let attempt = 0; attempt < 8; attempt++) {
    code = randomRoomCode();
    const taken = await env.DB.prepare("SELECT room_code FROM live_rounds WHERE room_code = ?").bind(code).first();
    if (!taken) break;
    code = "";
  }
  if (!code) throw httpError(503, "Could not allocate a room code. Try again.");

  await env.DB.prepare(
    "INSERT INTO live_rounds (room_code, course_id, tee, payload_json, updated_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)"
  ).bind(code, courseId, tee, payloadJson).run();

  return json({ ok: true, roomCode: code, courseId, tee }, 201);
}

async function getLiveRound(env, code) {
  requireDb(env);
  const room = normalizeRoomCode(code);
  const row = await env.DB.prepare(
    "SELECT room_code, course_id, tee, payload_json, updated_at FROM live_rounds WHERE room_code = ?"
  ).bind(room).first();
  if (!row) return json({ ok: false, error: "No live round with that code." }, 404);
  return json({
    ok: true,
    roomCode: row.room_code,
    courseId: row.course_id,
    tee: row.tee,
    payload: parsePayload(row.payload_json),
    updatedAt: row.updated_at,
  });
}

async function putLiveRound(request, env, code) {
  requireDb(env);
  const room = normalizeRoomCode(code);
  const existing = await env.DB.prepare("SELECT room_code FROM live_rounds WHERE room_code = ?").bind(room).first();
  if (!existing) return json({ ok: false, error: "No live round with that code." }, 404);
  const body = await readJson(request);
  if (!body || typeof body !== "object") throw httpError(400, "Send a JSON live round.");
  const payload = body.payload !== undefined ? body.payload : body;
  const payloadJson = JSON.stringify(payload);
  if (payloadJson.length > MAX_PAYLOAD_CHARS) throw httpError(413, "That live round is too large to store.");
  const tee = body.tee === undefined ? null : cleanText(body.tee, 40);
  if (body.tee === undefined) {
    await env.DB.prepare(
      "UPDATE live_rounds SET payload_json = ?, updated_at = CURRENT_TIMESTAMP WHERE room_code = ?"
    ).bind(payloadJson, room).run();
  } else {
    await env.DB.prepare(
      "UPDATE live_rounds SET payload_json = ?, tee = ?, updated_at = CURRENT_TIMESTAMP WHERE room_code = ?"
    ).bind(payloadJson, tee, room).run();
  }
  return json({ ok: true, roomCode: room });
}

/**
 * One phone's scores inside a live round. Written in a single statement so two phones
 * saving at the same moment can't erase each other.
 */
async function putLiveEntry(request, env, code) {
  requireDb(env);
  const room = normalizeRoomCode(code);
  const body = await readJson(request, 40_000);
  const entryId = body && typeof body.entryId === "string" ? body.entryId : "";
  if (!/^[a-z0-9]{6,24}$/.test(entryId)) throw httpError(400, "entryId must be 6 to 24 letters and numbers.");
  if (!body.entry || typeof body.entry !== "object") throw httpError(400, "Send the scores as entry.");
  const entryJson = JSON.stringify(body.entry);
  if (entryJson.length > 20_000) throw httpError(413, "Those scores are too large to share.");
  const row = await env.DB.prepare(
    `UPDATE live_rounds SET payload_json = json_set(payload_json, '$.entries', json_set(COALESCE(json_extract(payload_json, '$.entries'), '{}'), ?, json(?))),
       updated_at = CURRENT_TIMESTAMP
     WHERE room_code = ? AND length(payload_json) < ? RETURNING room_code, course_id, tee, payload_json, updated_at`
  ).bind("$." + '"' + entryId + '"', entryJson, room, MAX_PAYLOAD_CHARS - 20_000).first();
  if (!row) {
    const exists = await env.DB.prepare("SELECT room_code FROM live_rounds WHERE room_code = ?").bind(room).first();
    if (!exists) return json({ ok: false, error: "No live round with that code." }, 404);
    throw httpError(413, "That live round is full. Start a new one.");
  }
  return json({ ok: true, roomCode: row.room_code, courseId: row.course_id, tee: row.tee, payload: parsePayload(row.payload_json), updatedAt: row.updated_at });
}

/* ---------------- input helpers ---------------- */

async function readJson(request, maxBytes) {
  const limit = maxBytes || MAX_JSON_BYTES;
  const buf = await request.arrayBuffer();
  if (buf.byteLength > limit) throw httpError(413, "Request body is too large.");
  if (!buf.byteLength) throw httpError(400, "Request body is empty.");
  try {
    return JSON.parse(new TextDecoder().decode(buf));
  } catch (_) {
    throw httpError(400, "Request body must be JSON.");
  }
}

async function readAudio(request, url) {
  const holeQ = clampInt(url.searchParams.get("hole"), 1, 18);
  const parQ = clampInt(url.searchParams.get("par"), 3, 6);
  const type = request.headers.get("content-type") || "";

  if (type.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("audio");
    if (!file || typeof file === "string") throw httpError(400, "Attach the recording as the audio field.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    return {
      bytes,
      hole: clampInt(form.get("hole"), 1, 18) ?? holeQ,
      par: clampInt(form.get("par"), 3, 6) ?? parQ,
    };
  }

  if (type.includes("application/json")) {
    const body = await readJson(request, MAX_AUDIO_BYTES * 2);
    if (!body || typeof body.audioBase64 !== "string") throw httpError(400, "Send audioBase64, or upload multipart audio.");
    return {
      bytes: base64ToBytes(body.audioBase64),
      hole: clampInt(body.hole, 1, 18) ?? holeQ,
      par: clampInt(body.par, 3, 6) ?? parQ,
    };
  }

  const buf = await request.arrayBuffer();
  if (!buf.byteLength) throw httpError(400, "No audio was included.");
  return { bytes: new Uint8Array(buf), hole: holeQ, par: parQ };
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x2000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(value) {
  let raw = String(value).trim();
  const dataUri = raw.match(/^data:[^;]+;base64,(.+)$/i);
  if (dataUri) raw = dataUri[1];
  raw = raw.replace(/\s+/g, "");
  try {
    const bin = atob(raw);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch (_) {
    throw httpError(400, "audioBase64 is not valid base64.");
  }
}

function normalizeTees(tees) {
  if (!Array.isArray(tees)) return [];
  return tees.slice(0, 12).map((t) => {
    if (!t || typeof t !== "object") return { name: null, yardages: normalizeHoleList(null, 1, 900), rating: null, slope: null };
    return {
      name: typeof t.name === "string" ? t.name : null,
      yardages: normalizeHoleList(t.yardages, 1, 900),
      rating: finiteOrNull(t.rating),
      slope: finiteOrNull(t.slope),
    };
  });
}

function normalizeHoleList(list, min, max) {
  const out = new Array(18).fill(null);
  if (!Array.isArray(list)) return out;
  for (let i = 0; i < 18; i++) {
    const n = Number(list[i]);
    out[i] = Number.isFinite(n) && n >= min && n <= max ? n : null;
  }
  return out;
}

function rowToRound(row) {
  return {
    id: row.id,
    playerKey: row.player_key,
    courseId: row.course_id,
    courseName: row.course_name,
    tee: row.tee,
    playedDate: row.played_date,
    payload: parsePayload(row.payload_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parsePayload(text) {
  try { return JSON.parse(text); } catch (_) { return null; }
}

function randomRoomCode() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < 6; i++) out += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  return out;
}

function normalizeRoomCode(code) {
  const room = String(code || "").trim().toUpperCase();
  if (!/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(room)) {
    throw httpError(400, "Room code must be 6 characters, using letters and numbers except 0, O, 1, and I.");
  }
  return room;
}

function cleanText(value, max) {
  if (value == null) return null;
  const s = String(value).trim();
  if (!s) return null;
  return s.slice(0, max);
}

function clampInt(value, min, max) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const i = Math.round(n);
  if (i < min || i > max) return null;
  return i;
}

function finiteOrNull(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  err.expose = true;
  return err;
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Crew-Passcode",
    "Access-Control-Max-Age": "86400",
  };
}

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders(),
    },
  });
}

/** Shared with community.js. */
const helpers = { json, httpError, readJson, cleanText, requireDb, normalizeTees, normalizeHoleList };
