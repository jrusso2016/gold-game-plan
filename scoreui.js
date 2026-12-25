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
  function touch(r) { r.updatedAt = new Date().toISOString(); persist(); }

  function setScore(pi, h, v) {
    var r = getRound(true);
    var p = r.players[pi]; if (!p) return;
    p.scores[h] = SC.cleanScore(v);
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
          return '<td><div class="sc-cell">' + '<span class="sn-badge">' + (sc != null ? SC.badgeHtml(sc, c.pars[i]) : "") + "</span>" + scoreSelect(pi, i, c.pars[i], sc, "card", true, p.name) + "</div></td>";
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
    return '<div class="hist-detail">' + nine(0, 9, "Out") + nine(9, 18, "In") + "</div>";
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
      ui.clearAsk = false; persist();
      flash("New round started. Past rounds and clubs are unchanged.");
      renderScorecard();
      var m2 = $("scMsg"); if (m2) m2.textContent = ui.msg;
    } else if (a === "hist-toggle") { var id = b.dataset.id; ui.openHistory[id] = !ui.openHistory[id]; renderScorecard(); }
    else if (a === "hist-del") { ui.deleteAsk = b.dataset.id; renderScorecard(); }
    else if (a === "hist-del-no") { ui.deleteAsk = null; renderScorecard(); }
    else if (a === "hist-del-yes") {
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
    exportData: exportData,
    importData: importData,
    onTeeChange: function () {
      var r = getRound(false);
      if (r) { r.tee = tee(); persist(); }
    }
  };
})();
