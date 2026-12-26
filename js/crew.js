/* Golf Game Plan — crew tools: say a score, ask the caddie, round recap, shared live rounds, cloud backup.
 * All of these use the crew passcode. Scores always live on this phone first; these are extras on top.
 */
(function () {
  "use strict";
  var Cloud = window.GolfCloud, App = window.GolfApp, SC = window.GolfScorecard, C = window.GolfCourses;
  var esc = Cloud.esc;
  var LIVE_KEY = "golfGamePlan.v1.liveRound", BACKUP_KEY = "golfGamePlan.v1.cloudBackup";

  function $(id) { return document.getElementById(id); }
  function load(key) { try { return JSON.parse(localStorage.getItem(key)) || null; } catch (e) { return null; } }
  function save(key, v) { try { if (v) localStorage.setItem(key, JSON.stringify(v)); else localStorage.removeItem(key); } catch (e) {} }
  function message(err) { return err.cancelled ? "" : err.message; }

  /* ---------------- say a score ---------------- */
  var recording = null;
  var MAX_SECONDS = 15;

  /* Resolves with the parsed score once the golfer taps stop (or after 15 seconds). */
  function startVoice(hole, par, onState) {
    if (!navigator.mediaDevices || !window.MediaRecorder) return Promise.reject(new Error("This browser can't record sound. Use the dropdowns."));
    var mine = { cancelled: false };
    recording = mine;
    return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      return new Promise(function (resolve, reject) {
        var chunks = [], rec;
        function release() { stream.getTracks().forEach(function (t) { t.stop(); }); clearTimeout(mine.timer); }
        if (mine.cancelled) { release(); reject(Object.assign(new Error(""), { cancelled: true })); return; }
        try { rec = new MediaRecorder(stream); } catch (e) { release(); reject(new Error("This browser can't record sound. Use the dropdowns.")); return; }
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onerror = function () { release(); reject(new Error("Recording stopped. Try again.")); };
        rec.onstop = function () {
          release();
          if (mine.cancelled) reject(Object.assign(new Error(""), { cancelled: true }));
          else resolve(new Blob(chunks, { type: rec.mimeType || "audio/mp4" }));
        };
        mine.stop = function () { if (rec.state !== "inactive") rec.stop(); };
        mine.timer = setTimeout(mine.stop, MAX_SECONDS * 1000);
        rec.start();
        onState("recording");
      });
    }, function () {
      throw new Error("The microphone is turned off for this site. Use the dropdowns.");
    }).then(function (blob) {
      onState("reading");
      var form = new FormData();
      form.append("audio", blob, "score");
      form.append("hole", hole);
      form.append("par", par);
      return Cloud.api("voice-score", { crew: true, form: form });
    }).then(function (r) {
      if (mine.cancelled) throw Object.assign(new Error(""), { cancelled: true });
      return r;
    }).finally(function () { if (recording === mine) recording = null; });
  }
  function stopVoice() { if (recording && recording.stop) recording.stop(); }
  function cancelVoice() { if (recording) { recording.cancelled = true; if (recording.stop) recording.stop(); } }

  /* ---------------- ask the caddie (Hole tab) ---------------- */
  var caddie = { open: false, distance: "", lie: "fairway", wind: "calm", elevation: "level", obstacles: "", busy: false, msg: "", answer: null };
  var CHOICES = {
    lie: ["tee", "fairway", "light rough", "deep rough", "fairway bunker", "greenside bunker", "pine straw", "bare dirt"],
    wind: ["calm", "into the wind", "downwind", "crosswind"],
    elevation: ["level", "uphill", "downhill"]
  };

  function selectHtml(name, label) {
    return '<label class="field"><span>' + label + '</span><select name="' + name + '">' + CHOICES[name].map(function (v) {
      return "<option" + (caddie[name] === v ? " selected" : "") + ">" + v + "</option>";
    }).join("") + "</select></label>";
  }

  function drawCaddie() {
    var host = $("caddieCard");
    if (!host) return;
    var a = caddie.answer;
    host.innerHTML = '<details class="card"' + (caddie.open ? " open" : "") + '><summary class="crew-sum">Ask the caddie</summary>' +
      '<p class="muted small">Suggests a shot from the clubs and distances in your bag.</p>' +
      '<form class="caddie-form"><label class="field"><span>Yards to the target</span><input name="distance" type="text" inputmode="numeric" maxlength="3" autocomplete="off" value="' + esc(caddie.distance) + '"></label>' +
      selectHtml("lie", "Ball is on") + selectHtml("wind", "Wind") + selectHtml("elevation", "Green is") +
      '<label class="field caddie-wide"><span>Anything in the way? (optional)</span><input name="obstacles" type="text" maxlength="120" autocomplete="off" value="' + esc(caddie.obstacles) + '"></label>' +
      '<button type="submit" class="btn btn-primary caddie-wide"' + (caddie.busy ? " disabled" : "") + ">" + (caddie.busy ? "Thinking…" : "What should I hit?") + "</button></form>" +
      '<div role="status">' + (caddie.msg ? '<p class="msg">' + esc(caddie.msg) + "</p>" : "") +
      (a ? '<div class="crew-answer"><strong>' + esc(a.club ? (a.shotType === "punch" ? "Punch " : "Full ") + a.club : "Suggestion") + "</strong><p>" + esc(a.recommendation) + "</p>" + (a.reason ? '<p class="muted small">' + esc(a.reason) + "</p>" : "") + "</div>" : "") +
      "</div></details>";
    host.querySelector("details").addEventListener("toggle", function (e) { caddie.open = e.target.open; });
  }

  function askCaddie() {
    var yards = Number(caddie.distance);
    if (!(yards >= 1 && yards <= 700)) { caddie.msg = "Enter the yards to your target, 1 to 700."; drawCaddie(); return; }
    var course = App.course(), bag = App.bag();
    caddie.busy = true; caddie.msg = ""; caddie.answer = null; drawCaddie();
    Cloud.api("shot-advice", { crew: true, json: {
      distanceYards: yards, par: course.pars[App.prefs().hole], lie: caddie.lie, wind: caddie.wind,
      elevation: caddie.elevation, obstacles: caddie.obstacles || null,
      targetWindow: { min: bag.targetMin, max: bag.targetMax }, clubs: App.clubs()
    } }).then(function (r) { caddie.answer = r; }, function (err) { caddie.msg = message(err); })
      .then(function () { caddie.busy = false; drawCaddie(); });
  }

  /* ---------------- Scorecard tab ---------------- */
  var recap = { courseId: null, text: "", msg: "", busy: false };

  function recapHtml() {
    if (recap.courseId !== App.course().id) recap = { courseId: App.course().id, text: "", msg: "", busy: false };
    return '<div class="card"><h3>Round recap</h3>' +
      (recap.text ? '<p class="crew-answer">' + esc(recap.text) + "</p>" : '<p class="muted small">A few sentences on where the strokes went and what to work on, from the scores and details you logged.</p>') +
      '<p class="msg" role="status">' + esc(recap.msg) + "</p>" +
      '<button type="button" class="btn btn-secondary" data-crew="recap"' + (recap.busy ? " disabled" : "") + ">" + (recap.busy ? "Writing…" : recap.text ? "Write it again" : "Write my recap") + "</button></div>";
  }

  function writeRecap() {
    var course = App.course(), round = window.GolfScoreUI.currentRound();
    var p = round && round.players[0];
    if (!p || !p.scores.some(function (s) { return s != null; })) { recap.msg = "Enter some scores first."; drawTools(); return; }
    var t = SC.playerTotals(p.scores, course.pars, p.putts);
    var yards = course.tees[round.tee] || [];
    var holes = [];
    p.scores.forEach(function (s, h) {
      if (s != null) holes.push({ hole: h + 1, par: course.pars[h], yards: yards[h] || null, score: s, putts: p.putts[h], details: SC.getDetail(p, h) });
    });
    var mine = recap;
    mine.busy = true; mine.msg = ""; drawTools();
    Cloud.api("recap", { crew: true, json: {
      courseName: course.name, tee: round.tee, parTotal: t.total.par, scoreTotal: t.total.strokes,
      stats: Object.assign({ holesPlayed: t.total.played }, SC.computeRoundStats(round, course, 0)), holes: holes
    } }).then(function (r) { mine.text = r.recap; }, function (err) { mine.msg = message(err); })
      .then(function () { mine.busy = false; drawTools(); });
  }

  /* ---------------- shared live round ---------------- */
  var live = load(LIVE_KEY); // { code, entryId, courseId }
  var liveView = { data: null, msg: "", busy: false, code: "" };
  var pushTimer = null;

  function newEntryId() {
    var a = new Uint8Array(12);
    crypto.getRandomValues(a);
    return Array.from(a, function (b) { return "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]; }).join("");
  }
  function inviteUrl() { return location.origin + "/#join=" + live.code; }

  function liveRows() {
    var d = liveView.data, pars = d.course.pars, rows = [];
    Object.keys(d.entries || {}).forEach(function (k) {
      (d.entries[k].players || []).forEach(function (p) {
        var t = SC.playerTotals(p.scores, pars, null).total;
        rows.push({ name: p.name, played: t.played, strokes: t.strokes, vs: t.vsPar, mine: k === live.entryId });
      });
    });
    return rows.sort(function (a, b) { return (b.played > 0) - (a.played > 0) || a.vs - b.vs || b.played - a.played; });
  }

  function staleScores() {
    var r = window.GolfScoreUI.currentRound();
    return r && SC.roundHasScores(r) && r.date !== SC.todayISO() ? r.date : null;
  }

  function liveHtml() {
    var head = '<div class="card"><h3>Play together</h3>';
    var msg = '<p class="msg" role="status">' + esc(liveView.msg) + "</p>";
    if (!live) {
      return head + '<p class="muted small">Share a live leaderboard. Each phone keeps its own scores and everyone sees the standings.</p>' +
        '<button type="button" class="btn btn-secondary btn-block" data-crew="live-start"' + (liveView.busy ? " disabled" : "") + ">Start a shared round here</button>" +
        '<form class="crew-line" data-crew-form="join"><label class="field"><span>Or enter a round code</span><input name="code" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" value="' + esc(liveView.code) + '"></label><button type="submit" class="btn btn-outline">Join</button></form>' + msg + "</div>";
    }
    if (live.courseId !== App.course().id) {
      return head + "<p>Your shared round <strong>" + esc(live.code) + '</strong> is on another course.</p><div class="btn-row"><button type="button" class="btn btn-secondary" data-crew="live-go">Go to it</button><button type="button" class="btn btn-outline" data-crew="live-leave">Leave it</button></div>' + msg + "</div>";
    }
    var stale = staleScores();
    var rows = liveView.data ? liveRows() : [];
    return head + '<p>Round code <strong class="live-code">' + esc(live.code) + "</strong></p>" +
      (stale ? '<p class="crew-warn">The scores on this card are from ' + esc(SC.fmtDate(stale)) + ", so they aren't shared. Tap New / Clear Round below to start today's.</p>" : "") +
      (rows.length ? '<table class="live-table"><thead><tr><th scope="col">Player</th><th scope="col">To par</th><th scope="col">Thru</th><th scope="col">Score</th></tr></thead><tbody>' + rows.map(function (r) {
        return '<tr><th scope="row">' + esc(r.name) + (r.mine ? ' <span class="muted small">this phone</span>' : "") + "</th><td>" + SC.fmtVs(r.vs, r.played) + "</td><td>" + (r.played || "—") + "</td><td>" + (r.played ? r.strokes : "—") + "</td></tr>";
      }).join("") + "</tbody></table>" : '<p class="muted small">Standings show up here once someone has a score.</p>') + msg +
      '<div class="btn-row"><button type="button" class="btn btn-primary btn-sm" data-crew="live-invite">Invite</button><button type="button" class="btn btn-secondary btn-sm" data-crew="live-refresh">Refresh</button><button type="button" class="btn btn-outline btn-sm" data-crew="live-leave">Leave</button></div></div>';
  }

  function setLive(v) { live = v; save(LIVE_KEY, v); liveView.data = null; liveView.msg = ""; }
  function liveFailed(err) {
    if (err.status === 404) { setLive(null); liveView.msg = "That shared round is no longer there."; }
    else liveView.msg = message(err);
  }

  function startLive() {
    var c = App.course();
    var course = { id: c.id, name: c.name, location: c.location, pars: c.pars, names: c.names, tees: c.tees };
    if (c.hcp) course.hcp = c.hcp;
    if (c.teeInfo) course.teeInfo = c.teeInfo;
    liveView.busy = true; liveView.msg = ""; drawTools();
    Cloud.api("live-rounds", { crew: true, json: { courseId: c.id, tee: App.tee(), payload: { course: course, entries: {} } } })
      .then(function (r) { setLive({ code: r.roomCode, entryId: newEntryId(), courseId: c.id }); return syncLive(true); })
      .catch(liveFailed)
      .then(function () { liveView.busy = false; drawTools(); });
  }

  function joinLive(code) {
    code = String(code || "").trim().toUpperCase();
    liveView.code = code;
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) { liveView.msg = "Round codes are 6 letters and numbers."; drawTools(); return; }
    Cloud.api("live-rounds/" + code, { crew: true }).then(function (r) {
      var c = r.payload && r.payload.course;
      if (!c) throw new Error("That shared round can't be opened.");
      if (!App.courses().some(function (x) { return x.id === c.id; })) App.putCourse(C.normalizeCourse(c));
      setLive({ code: code, entryId: live && live.code === code ? live.entryId : newEntryId(), courseId: c.id });
      liveView.data = r.payload; liveView.code = "";
      App.openCourse(c.id, "score");
      return syncLive(true);
    }).catch(liveFailed).then(drawTools);
  }

  /* Send this phone's scores (when they're from today) and read back everyone's. */
  function syncLive(send) {
    if (!live) return Promise.resolve();
    var mine = live;
    var here = App.course().id === mine.courseId;
    var round = here ? window.GolfScoreUI.currentRound() : null;
    var share = send && round && round.date === SC.todayISO();
    var call = share
      ? Cloud.api("live-rounds/" + mine.code + "/entries", { crew: true, quiet: true, json: { entryId: mine.entryId, entry: {
          tee: round.tee, players: round.players.map(function (p) { return { name: p.name, scores: p.scores }; }) } } })
      : Cloud.api("live-rounds/" + mine.code, { crew: true, quiet: true });
    return call.then(function (r) {
      if (live !== mine) return;
      liveView.data = r.payload; liveView.msg = "";
    }, function (err) { if (live === mine) liveFailed(err); });
  }

  function scoresChanged(round) {
    if (!live || round.courseId !== live.courseId) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { syncLive(true).then(drawTools); }, 1200);
  }

  setInterval(function () {
    if (live && !document.hidden && $("crewTools") && !$("viewScore").hidden && !$("plannerApp").hidden) syncLive(true).then(drawTools);
  }, 25000);
  window.addEventListener("online", function () { if (live) syncLive(true).then(drawTools); sendBackups(true); });

  /* ---------------- cloud backup of Past Rounds ---------------- */
  var backup = load(BACKUP_KEY); // { key, sent: { roundId: true } }
  var backupView = { msg: "", busy: false, name: "" };

  function backupHtml() {
    var head = '<div class="card"><h3>Cloud backup</h3>';
    var msg = '<p class="msg" role="status">' + esc(backupView.msg) + "</p>";
    var dis = backupView.busy ? " disabled" : "";
    if (!backup) {
      return head + '<p class="muted small">Keep a copy of your Past Rounds so you can get them back on a new phone. Pick a name only you use. Anyone in the crew who types the same name can see those rounds.</p>' +
        '<form class="crew-line" data-crew-form="backup"><label class="field"><span>Backup name</span><input name="key" type="text" maxlength="40" autocomplete="off" autocapitalize="none" spellcheck="false" value="' + esc(backupView.name) + '"></label><button type="submit" class="btn btn-secondary"' + dis + ">Turn on</button></form>" + msg + "</div>";
    }
    var rounds = window.GolfScoreUI.exportData().history;
    var waiting = rounds.filter(function (r) { return !backup.sent[r.id]; }).length;
    return head + "<p>On, under the name <strong>" + esc(backup.key) + "</strong>. " + (waiting ? waiting + (waiting === 1 ? " round is" : " rounds are") + " waiting to be copied." : "All your Past Rounds are copied.") + "</p>" + msg +
      '<div class="btn-row">' + (waiting ? '<button type="button" class="btn btn-secondary btn-sm" data-crew="backup-now"' + dis + ">Back up now</button>" : "") + '<button type="button" class="btn btn-outline btn-sm" data-crew="backup-off">Turn off</button></div></div>';
  }

  function turnOnBackup(name) {
    var key = String(name || "").trim().toLowerCase().replace(/\s+/g, "-");
    backupView.name = name;
    if (!/^[a-z0-9_-]{3,40}$/.test(key)) { backupView.msg = "Use at least 3 letters or numbers, with no symbols."; drawTools(); return; }
    backupView.busy = true; backupView.msg = "Checking…"; drawTools();
    Cloud.api("rounds?playerKey=" + encodeURIComponent(key), { crew: true }).then(function (r) {
      backup = { key: key, sent: {} };
      var data = window.GolfScoreUI.exportData(), have = {}, added = 0;
      data.history.forEach(function (h) { have[h.id] = true; });
      var merged = data.history.slice();
      r.rounds.forEach(function (row) {
        if (!row.payload || !row.payload.id) return;
        backup.sent[row.payload.id] = true;
        if (!have[row.payload.id]) { merged.push(row.payload); added++; }
      });
      save(BACKUP_KEY, backup);
      if (added) window.GolfScoreUI.importData({ history: merged });
      return sendBackups(false).then(function () {
        if (added) { backupView.msg = added + (added === 1 ? " round was" : " rounds were") + " brought back to this phone."; window.GolfScoreUI.renderScorecard(); }
      });
    }).catch(function (err) { backupView.msg = message(err); }).then(function () { backupView.busy = false; drawTools(); });
  }

  var sending = null;
  function sendBackups(quiet) {
    if (!backup) return Promise.resolve();
    if (sending) return sending;
    var mine = backup;
    function next() {
      if (backup !== mine) return Promise.resolve();
      var h = window.GolfScoreUI.exportData().history.filter(function (r) { return !mine.sent[r.id]; })[0];
      if (!h) { backupView.msg = ""; return Promise.resolve(); }
      return Cloud.api("rounds", { crew: true, quiet: quiet, json: {
        id: mine.key + "." + h.id, playerKey: mine.key, courseId: h.courseId || "unknown", courseName: h.courseName, tee: h.tee, playedDate: h.date, payload: h
      } }).then(function () { mine.sent[h.id] = true; save(BACKUP_KEY, mine); return next(); });
    }
    sending = next().catch(function (err) { backupView.msg = message(err); }).then(function () { sending = null; });
    return sending;
  }

  function roundDeleted(id) {
    if (!backup || !backup.sent[id]) return;
    Cloud.api("rounds/" + encodeURIComponent(backup.key + "." + id) + "?playerKey=" + encodeURIComponent(backup.key), { method: "DELETE", crew: true, quiet: true })
      .then(function () { delete backup.sent[id]; save(BACKUP_KEY, backup); }, function () {});
  }

  /* ---------------- drawing and events ---------------- */
  function drawTools() {
    var host = $("crewTools");
    if (!host || !Cloud.available()) return;
    // Don't redraw under someone who is typing a code or name.
    if (host.contains(document.activeElement) && document.activeElement.tagName === "INPUT" && !backupView.busy && !liveView.busy && host.dataset.typing) return;
    host.innerHTML = liveHtml() + recapHtml() + backupHtml();
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-crew]");
    if (!b) return;
    var a = b.dataset.crew;
    if (a === "recap") writeRecap();
    else if (a === "live-start") startLive();
    else if (a === "live-refresh") { liveView.msg = "Refreshing…"; drawTools(); syncLive(true).then(drawTools); }
    else if (a === "live-go") App.openCourse(live.courseId, "score");
    else if (a === "live-leave") { setLive(null); drawTools(); }
    else if (a === "live-invite") invite();
    else if (a === "backup-now") { backupView.busy = true; drawTools(); sendBackups(false).then(function () { backupView.busy = false; drawTools(); }); }
    else if (a === "backup-off") { backup = null; save(BACKUP_KEY, null); backupView.msg = "Backup is off. Copies already made are kept under that name."; drawTools(); }
  });

  function invite() {
    var text = "Join my round on Golf Game Plan. Code " + live.code;
    if (navigator.share) { navigator.share({ title: "Golf round", text: text, url: inviteUrl() }).catch(function () {}); return; }
    var done = function (ok) { liveView.msg = ok ? "Invite copied. Paste it in a text." : "Send them this link: " + inviteUrl(); drawTools(); };
    if (navigator.clipboard) navigator.clipboard.writeText(text + " " + inviteUrl()).then(function () { done(true); }, function () { done(false); });
    else done(false);
  }

  document.addEventListener("submit", function (e) {
    var f = e.target, kind = f.dataset.crewForm;
    if (kind) {
      e.preventDefault();
      $("crewTools").dataset.typing = "";
      if (kind === "join") joinLive(f.code.value); else turnOnBackup(f.key.value);
    } else if (f.classList.contains("caddie-form")) { e.preventDefault(); askCaddie(); }
  });
  document.addEventListener("input", function (e) {
    var f = e.target.form;
    if (f && f.dataset.crewForm) $("crewTools").dataset.typing = "1";
    if (f && f.classList.contains("caddie-form")) caddie[e.target.name] = e.target.value;
  });

  function openJoinLink() {
    var m = /^#join=([A-Za-z0-9]{6})$/.exec(location.hash);
    if (!m) return;
    App.openCourse(App.course().id, "score");
    joinLive(m[1]);
  }

  window.GolfCrew = {
    startVoice: startVoice, stopVoice: stopVoice, cancelVoice: cancelVoice,
    drawTools: drawTools, scoresChanged: scoresChanged,
    roundSaved: function () { sendBackups(true).then(drawTools); }, roundDeleted: roundDeleted
  };

  if (Cloud.available()) {
    drawCaddie();
    drawTools();
    openJoinLink();
    window.addEventListener("hashchange", openJoinLink);
    if (live && live.courseId === App.course().id) syncLive(false).then(drawTools);
    sendBackups(true);
  }
})();
