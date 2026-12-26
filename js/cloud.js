/* Golf Game Plan — talks to the site's own /api routes.
 * Holds the crew passcode (this device only), the passcode prompt, and a small dialog helper.
 */
(function () {
  "use strict";

  var PASS_KEY = "golfGamePlan.v1.crewPasscode";
  var passMemory = null;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* The offline single-file copy has no server behind it. */
  function available() { return /^https?:$/.test(location.protocol); }

  function getPass() {
    if (passMemory) return passMemory;
    try { return localStorage.getItem(PASS_KEY) || ""; } catch (e) { return ""; }
  }
  function setPass(v) {
    passMemory = v || null;
    try { if (v) localStorage.setItem(PASS_KEY, v); else localStorage.removeItem(PASS_KEY); } catch (e) {}
  }

  /* ---------------- dialog ---------------- */
  // Returns { box, close }. onClose runs once, however the dialog closes.
  function dialog(opts) {
    var back = document.createElement("div");
    var opener = document.activeElement;
    var closed = false;
    back.className = "modal-backdrop sm-backdrop x-dialog";
    back.innerHTML = '<div class="modal sm-modal" role="dialog" aria-modal="true" aria-label="' + esc(opts.label) + '" tabindex="-1">' + opts.html + "</div>";
    document.body.appendChild(back);
    document.body.classList.add("sm-open");
    var box = back.firstChild;
    function close(value) {
      if (closed) return;
      closed = true;
      document.removeEventListener("keydown", onKey, true);
      back.remove();
      var score = document.getElementById("scoreModal");
      if (!document.querySelector(".x-dialog") && (!score || score.hidden)) document.body.classList.remove("sm-open");
      if (opener && document.contains(opener)) { try { opener.focus({ preventScroll: true }); } catch (e) {} }
      if (opts.onClose) opts.onClose(value);
    }
    function onKey(e) {
      var all = document.querySelectorAll(".x-dialog");
      if (all[all.length - 1] !== back) return;
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (!opts.sticky) close(); return; }
      if (e.key !== "Tab") return;
      e.stopPropagation();
      var f = Array.prototype.filter.call(box.querySelectorAll("button:not([disabled]), select, input:not([type=file]), textarea, a[href]"), function (x) { return x.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === box)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
    document.addEventListener("keydown", onKey, true);
    box.addEventListener("click", function (e) { if (e.target.closest("[data-x-close]")) close(); });
    try { box.focus({ preventScroll: true }); } catch (e) {}
    return { box: box, close: close };
  }

  /* ---------------- passcode ---------------- */
  var asking = null;
  function askPasscode(message) {
    if (asking) return asking;
    asking = new Promise(function (resolve) {
      var d = dialog({
        label: "Crew passcode",
        html: '<form class="x-pass"><div class="sm-head"><h2>Crew passcode</h2><button type="button" class="icon-btn" data-x-close aria-label="Close">✕</button></div>' +
          '<div class="sm-body"><p class="muted">' + esc(message || "Reading cards, voice scoring, the caddie, backups and shared rounds are for our crew. Enter the passcode once and this phone remembers it.") + "</p>" +
          '<label class="field"><span>Passcode</span><input type="password" name="pass" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" required></label>' +
          '<label class="sc-toggle"><input type="checkbox" name="show"><span>Show what I type</span></label></div>' +
          '<div class="sm-foot"><div class="btn-row"><button type="submit" class="btn btn-primary">Continue</button><button type="button" class="btn btn-outline" data-x-close>Not now</button></div></div></form>',
        onClose: function (value) { asking = null; resolve(value || ""); }
      });
      var form = d.box.querySelector("form");
      form.pass.focus();
      form.show.addEventListener("change", function () { form.pass.type = form.show.checked ? "text" : "password"; });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var v = form.pass.value.trim();
        if (v) d.close(v);
      });
    });
    return asking;
  }

  function fail(message, extra) { return Object.assign(new Error(message), extra || {}); }

  /* opts: method, json, form, crew (needs the passcode), quiet (never show the prompt), timeout */
  function api(path, opts) {
    opts = opts || {};
    if (!available()) return Promise.reject(fail("This needs the website. The offline copy can't reach it."));

    function send(pass) {
      var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      var timer = ctrl && setTimeout(function () { ctrl.abort(); }, opts.timeout || 45000);
      var headers = { Accept: "application/json" };
      if (opts.json !== undefined) headers["Content-Type"] = "application/json";
      if (pass) headers["X-Crew-Passcode"] = encodePass(pass);
      return fetch("/api/" + path, {
        method: opts.method || (opts.json !== undefined || opts.form ? "POST" : "GET"),
        headers: headers,
        body: opts.json !== undefined ? JSON.stringify(opts.json) : opts.form,
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (res) {
        return res.json().catch(function () { return null; }).then(function (data) { return { res: res, data: data }; });
      }, function (err) {
        throw fail(err && err.name === "AbortError" ? "That took too long. Try again." : "No connection right now. Try again when you have signal.", { offline: true });
      }).finally(function () { if (timer) clearTimeout(timer); });
    }

    function attempt(pass) {
      return send(opts.crew ? pass : "").then(function (r) {
        if (r.res.ok && r.data) {
          if (opts.crew) setPass(pass);
          return r.data;
        }
        if (r.res.status === 401 && opts.crew) {
          if (getPass() === pass) setPass("");
          if (opts.quiet) throw fail("Enter the crew passcode to use this.", { status: 401 });
          return askPasscode("That passcode didn't match. Check it and try again.").then(retry);
        }
        throw fail((r.data && r.data.error) || "The site had a problem. Try again in a moment.", { status: r.res.status, data: r.data });
      });
    }
    function retry(pass) {
      if (!pass) throw fail("", { cancelled: true });
      return attempt(pass);
    }

    if (!opts.crew || getPass()) return Promise.resolve(getPass()).then(attempt);
    if (opts.quiet) return Promise.reject(fail("Enter the crew passcode to use this.", { status: 401 }));
    return askPasscode().then(retry);
  }

  /* Header values can't hold every character. fetch() throws on them, so say so in plain words instead. */
  function encodePass(p) {
    if (/^[\x20-\x7e]+$/.test(p)) return p;
    setPass("");
    throw fail("The passcode can only use plain letters, numbers and symbols.");
  }

  window.GolfCloud = {
    available: available, api: api, dialog: dialog, esc: esc,
    hasPasscode: function () { return !!getPass(); },
    forgetPasscode: function () { setPass(""); }
  };
})();
