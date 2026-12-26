/* Golf Game Plan — add a scorecard: photo -> the card reader fills in what it can -> the golfer checks it -> save.
 * Anything the reader couldn't read stays blank. Nothing is guessed, and nothing saves until every hole is filled in.
 */
(function () {
  "use strict";
  var Cloud = window.GolfCloud, App = window.GolfApp;
  var esc = Cloud.esc;
  var HOLES = Array.from({ length: 18 }, function (_, i) { return i; });
  var MAX_TEES = 8;

  var card = null; // the draft being checked
  var dlg = null;
  var busy = false;
  var note = "";

  function blanks() { return new Array(18).fill(null); }
  function newTee(name) { return { name: name || "", yardages: blanks(), rating: null, slope: null }; }
  function num(v, min, max) {
    var n = Number(v);
    return v === "" || v == null || !isFinite(n) || n < min || n > max ? null : n;
  }
  function sum(list, from, to) { return list.slice(from, to).reduce(function (a, b) { return a + (b || 0); }, 0); }

  function open(place) {
    if (dlg) return;
    place = place || {};
    card = {
      name: place.name || "", city: place.city || "", region: place.region || "", country: place.country || "",
      lat: place.lat != null ? place.lat : null, lon: place.lon != null ? place.lon : null, osmRef: place.osmRef || null,
      pars: blanks(), handicaps: blanks(), tees: [], checked: false, readFromPhoto: false, replaceId: null
    };
    note = "";
    dlg = Cloud.dialog({ label: "Add a scorecard", html: "", sticky: true, onClose: function () { dlg = null; card = null; busy = false; } });
    dlg.box.classList.add("scan-box");
    dlg.box.addEventListener("click", onClick);
    dlg.box.addEventListener("change", onChange);
    dlg.box.addEventListener("input", onInput);
    drawStart();
  }

  function shell(title, body, foot) {
    dlg.box.innerHTML = '<div class="sm-head"><h2>' + esc(title) + '</h2><button type="button" class="icon-btn" data-scan="close" aria-label="Close">✕</button></div>' +
      '<div class="sm-body">' + body + "</div>" + (foot ? '<div class="sm-foot">' + foot + "</div>" : "");
  }

  function photoInput(label, cls) {
    return '<label class="btn ' + cls + ' file-btn">' + label + '<input type="file" accept="image/*" data-scan-file hidden></label>';
  }

  function drawStart() {
    shell(card.name ? "Add the card for " + card.name : "Add a scorecard",
      '<p>Take a flat, well-lit photo of the side with the yardages. The app reads it, then you check every number before it saves.</p>' +
      '<div class="scan-start">' + photoInput("Take or choose a photo", "btn-primary btn-block") +
      '<button type="button" class="btn btn-outline btn-block" data-scan="manual">Type it in instead</button></div>' +
      '<p class="msg" role="status">' + esc(note) + "</p>");
  }

  function drawBusy(text) {
    shell("Reading the card", '<p class="scan-wait" role="status"><span class="spin" aria-hidden="true"></span>' + esc(text) + "</p>");
  }

  /* Shrink the photo on the phone so it uploads fast and stays under the size limit. */
  function shrink(file) {
    function draw(img, w, h) {
      var scale = Math.min(1, 2000 / Math.max(w, h));
      var canvas = document.createElement("canvas");
      canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.85);
    }
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try { resolve(draw(img, img.naturalWidth, img.naturalHeight)); } catch (e) { reject(e); }
        URL.revokeObjectURL(url);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("That file couldn't be opened as a photo.")); };
      img.src = url;
    });
  }

  /* A second photo only fills blanks and adds new tees. It never changes a number already on screen. */
  function mergeRead(r) {
    function fill(target, source) { HOLES.forEach(function (h) { if (target[h] == null && source[h] != null) target[h] = source[h]; }); }
    if (!card.name && r.courseName) card.name = r.courseName;
    fill(card.pars, r.pars); fill(card.handicaps, r.handicaps);
    r.tees.forEach(function (t, i) {
      if (!t.yardages.some(function (y) { return y != null; })) return;
      var name = (t.name || "Tee " + (i + 1)).trim();
      var same = card.tees.filter(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })[0];
      if (!same) {
        if (card.tees.length >= MAX_TEES) return;
        same = newTee(name); card.tees.push(same);
      }
      fill(same.yardages, t.yardages);
      if (same.rating == null) same.rating = t.rating;
      if (same.slope == null) same.slope = t.slope;
    });
    card.readFromPhoto = true;
    card.checked = false;
  }

  function readPhoto(file) {
    if (!file || busy) return;
    busy = true;
    var first = !card.readFromPhoto && !card.tees.length;
    drawBusy("Reading the numbers. This can take up to a minute.");
    var mine = card;
    shrink(file)
      .then(function (image) { return Cloud.api("scan-card", { crew: true, json: { imageBase64: image }, timeout: 90000 }); })
      .then(function (r) {
        if (card !== mine) return;
        busy = false;
        var got = r.pars.some(Boolean) || r.tees.some(function (t) { return t.yardages.some(Boolean); });
        if (!got) throw new Error("No numbers could be read from that photo. Try a closer, flatter one, or type it in.");
        mergeRead(r);
        note = "Blank boxes couldn't be read. Fill them in from the card.";
        drawReview();
      })
      .catch(function (err) {
        if (card !== mine) return;
        busy = false;
        note = err.cancelled ? "" : err.message;
        if (first) drawStart(); else drawReview();
      });
  }

  /* ---------------- check the numbers ---------------- */
  function cellInput(kind, h, value, label, extra) {
    return '<input type="text" inputmode="numeric" maxlength="3" class="scan-in' + (value == null ? " scan-blank" : "") + '" data-k="' + kind + '" data-h="' + h + '"' + (extra || "") +
      ' value="' + esc(value == null ? "" : value) + '" aria-label="' + esc(label) + '">';
  }

  function totalsHtml() {
    var p = card.pars;
    var rows = '<tr><th scope="row">Par</th><td>' + sum(p, 0, 9) + "</td><td>" + sum(p, 9, 18) + "</td><td>" + sum(p, 0, 18) + "</td></tr>" +
      card.tees.map(function (t) {
        var y = t.yardages;
        return '<tr><th scope="row">' + esc(t.name || "Tee") + "</th><td>" + sum(y, 0, 9).toLocaleString() + "</td><td>" + sum(y, 9, 18).toLocaleString() + "</td><td>" + sum(y, 0, 18).toLocaleString() + "</td></tr>";
      }).join("");
    return '<table class="scan-totals"><thead><tr><th></th><th scope="col">Out</th><th scope="col">In</th><th scope="col">Total</th></tr></thead><tbody>' + rows + "</tbody></table>";
  }

  function problems() {
    var out = [];
    if (!card.name.trim()) out.push("the course name");
    if (!card.city.trim() && card.lat == null) out.push("the city");
    var p = card.pars.filter(function (v) { return v == null; }).length;
    if (p) out.push(p + (p === 1 ? " par" : " pars"));
    if (!card.tees.length) out.push("at least one tee");
    var names = {};
    card.tees.forEach(function (t, i) {
      var label = t.name.trim() || "tee " + (i + 1);
      if (!t.name.trim()) out.push("a name for tee " + (i + 1));
      else if (names[label.toLowerCase()]) out.push("a different name for the second " + label + " tee");
      names[label.toLowerCase()] = true;
      var y = t.yardages.filter(function (v) { return v == null; }).length;
      if (y) out.push(y + " " + label + (y === 1 ? " yardage" : " yardages"));
    });
    return out;
  }

  function statusText() {
    var p = problems();
    if (p.length) return "Still needed: " + p.join(", ") + ".";
    return card.checked ? "Ready to save." : "Every box is filled. Check the totals against the card, then tick the box.";
  }

  function nineOnly() {
    var backEmpty = card.pars.slice(9).every(function (v) { return v == null; }) && card.tees.every(function (t) { return t.yardages.slice(9).every(function (v) { return v == null; }); });
    var frontFull = card.pars.slice(0, 9).every(Boolean) && card.tees.length && card.tees.every(function (t) { return t.yardages.slice(0, 9).every(Boolean); });
    return backEmpty && frontFull;
  }

  function drawReview() {
    var old = dlg.box.querySelector(".sm-body");
    var top = old && dlg.box.querySelector(".scan-holes") ? old.scrollTop : 0;
    var teeHead = card.tees.map(function (t, i) {
      return '<div class="scan-tee"><label class="field"><span>Tee ' + (i + 1) + ' name</span><input type="text" maxlength="30" data-k="tee" data-t="' + i + '" value="' + esc(t.name) + '"></label>' +
        '<label class="field"><span>Rating</span><input type="text" inputmode="decimal" maxlength="5" data-k="rating" data-t="' + i + '" value="' + esc(t.rating == null ? "" : t.rating) + '" placeholder="optional"></label>' +
        '<label class="field"><span>Slope</span><input type="text" inputmode="numeric" maxlength="3" data-k="slope" data-t="' + i + '" value="' + esc(t.slope == null ? "" : t.slope) + '" placeholder="optional"></label>' +
        '<button type="button" class="icon-btn" data-scan="drop-tee" data-t="' + i + '" aria-label="Remove tee ' + esc(t.name || i + 1) + '">✕</button></div>';
    }).join("");
    var rows = HOLES.map(function (h) {
      return "<tr><th scope=\"row\">" + (h + 1) + "</th><td>" + cellInput("par", h, card.pars[h], "Hole " + (h + 1) + " par") + "</td>" +
        card.tees.map(function (t, i) { return "<td>" + cellInput("yds", h, t.yardages[h], "Hole " + (h + 1) + " " + (t.name || "tee " + (i + 1)) + " yards", ' data-t="' + i + '"') + "</td>"; }).join("") +
        "<td>" + cellInput("hcp", h, card.handicaps[h], "Hole " + (h + 1) + " handicap, optional").replace(" scan-blank", "") + "</td></tr>";
    }).join("");
    shell("Check the card",
      (note ? '<p class="msg" role="status">' + esc(note) + "</p>" : "") +
      '<label class="field"><span>Course name</span><input type="text" maxlength="120" data-k="name" value="' + esc(card.name) + '"></label>' +
      '<div class="scan-place"><label class="field"><span>City</span><input type="text" maxlength="80" data-k="city" value="' + esc(card.city) + '"></label>' +
      '<label class="field"><span>State or region</span><input type="text" maxlength="80" data-k="region" value="' + esc(card.region) + '"></label></div>' +
      '<label class="field"><span>Country (if not the US)</span><input type="text" maxlength="80" data-k="country" value="' + esc(card.country) + '"></label>' +
      teeHead +
      '<div class="btn-row">' + (card.tees.length < MAX_TEES ? '<button type="button" class="btn btn-outline btn-sm" data-scan="add-tee">Add a tee</button>' : "") +
        photoInput("Read another photo", "btn-outline btn-sm") + "</div>" +
      '<div class="table-scroll"><table class="scan-holes"><thead><tr><th scope="col">Hole</th><th scope="col">Par</th>' +
        card.tees.map(function (t, i) { return '<th scope="col" data-th="' + i + '">' + esc(t.name || "Tee " + (i + 1)) + "</th>"; }).join("") +
        '<th scope="col">Hcp</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      '<div id="scanNine">' + nineHtml() + "</div>" +
      "<h3>Totals</h3>" + '<p class="muted small">These should match the totals printed on the card.</p><div id="scanTotals">' + totalsHtml() + "</div>",
      '<label class="sc-toggle"><input type="checkbox" data-k="checked"' + (card.checked ? " checked" : "") + "><span>I checked these numbers against the card</span></label>" +
      '<p class="muted small" id="scanStatus" role="status">' + esc(statusText()) + "</p>" +
      '<div class="btn-row"><button type="button" class="btn btn-primary" data-scan="share">Save for everyone</button><button type="button" class="btn btn-secondary" data-scan="local">Only on my phone</button></div>');
    dlg.box.querySelector(".sm-body").scrollTop = top;
    refresh();
  }

  function nineHtml() {
    return nineOnly() ? '<p class="muted small">Only nine holes filled in.</p><button type="button" class="btn btn-secondary btn-sm" data-scan="nine">It\'s a 9-hole course: play it twice</button>' : "";
  }

  function refresh() {
    var ready = !problems().length && card.checked && !busy;
    dlg.box.querySelectorAll('[data-scan="share"], [data-scan="local"]').forEach(function (b) { b.disabled = !ready; });
    dlg.box.querySelector("#scanStatus").textContent = statusText();
    dlg.box.querySelector("#scanTotals").innerHTML = totalsHtml();
    dlg.box.querySelector("#scanNine").innerHTML = nineHtml();
  }

  function onInput(e) {
    var t = e.target, k = t.dataset.k;
    if (!k || !card) return;
    var h = Number(t.dataset.h), tee = card.tees[Number(t.dataset.t)];
    if (k === "name" || k === "city" || k === "region" || k === "country") card[k] = t.value;
    else if (k === "par") card.pars[h] = num(t.value, 3, 6);
    else if (k === "hcp") card.handicaps[h] = num(t.value, 1, 18);
    else if (k === "yds") tee.yardages[h] = num(t.value, 30, 900);
    else if (k === "rating") tee.rating = num(t.value, 20, 90);
    else if (k === "slope") tee.slope = num(t.value, 55, 155);
    else if (k === "tee") { tee.name = t.value; dlg.box.querySelector('[data-th="' + t.dataset.t + '"]').textContent = t.value || "Tee " + (Number(t.dataset.t) + 1); }
    else return;
    if (k === "par" || k === "yds") t.classList.toggle("scan-blank", (k === "par" ? card.pars[h] : tee.yardages[h]) == null);
    refresh();
  }

  function onChange(e) {
    if (e.target.hasAttribute("data-scan-file")) { readPhoto(e.target.files && e.target.files[0]); return; }
    if (e.target.dataset.k === "checked") { card.checked = e.target.checked; refresh(); }
  }

  function payload() {
    return {
      name: card.name.trim(), city: card.city.trim(), region: card.region.trim(), country: card.country.trim(),
      lat: card.lat, lon: card.lon, osmRef: card.osmRef, pars: card.pars, handicaps: card.handicaps,
      tees: card.tees.map(function (t) { return Object.assign({}, t, { name: t.name.trim() }); }),
      replaceId: card.replaceId
    };
  }

  function finish(course, text) {
    App.putCourse(window.GolfFinder.toLocalCourse(course));
    window.GolfFinder.markSaved(course);
    var id = course.id;
    shell("Saved", "<p><strong>" + esc(course.name) + "</strong> " + esc(text) + "</p>",
      '<div class="btn-row"><button type="button" class="btn btn-primary" data-scan="play" data-id="' + esc(id) + '">Open the game plan</button><button type="button" class="btn btn-outline" data-scan="close">Close</button></div>');
  }

  function share() {
    busy = true; refresh();
    dlg.box.querySelector("#scanStatus").textContent = "Saving…";
    var mine = card;
    Cloud.api("courses", { crew: true, json: payload() }).then(function (r) {
      if (card !== mine) return;
      finish(r.course, "is saved. Any golfer who searches near it can open it now.");
    }).catch(function (err) {
      if (card !== mine) return;
      busy = false;
      if (err.data && err.data.code === "exists") { drawExists(err.data.course); return; }
      refresh();
      if (!err.cancelled) dlg.box.querySelector("#scanStatus").textContent = err.message;
    });
  }

  function drawExists(course) {
    drawExists.course = course;
    var tees = course.tees.map(function (t) { return t.name + " " + sum(t.yardages, 0, 18).toLocaleString(); }).join(", ");
    shell("This course already has a card",
      "<p><strong>" + esc(course.name) + "</strong>" + (course.city ? " in " + esc(course.city) : "") + " was saved before: par " + sum(course.pars, 0, 18) + ", " + esc(tees) + " yards.</p>" +
      "<p>You can use that card, or replace its numbers with yours. When the pars match, tees you didn't enter are kept.</p>",
      '<div class="btn-row"><button type="button" class="btn btn-primary" data-scan="use-existing">Use the saved card</button><button type="button" class="btn btn-secondary" data-scan="replace">Replace with mine</button><button type="button" class="btn btn-outline" data-scan="back">Back</button></div>');
  }

  function onClick(e) {
    var b = e.target.closest("[data-scan]");
    if (!b || !dlg) return;
    var a = b.dataset.scan, t = Number(b.dataset.t);
    if (a === "close") {
      var typed = card.tees.length && dlg.box.querySelector(".scan-holes");
      if (typed && !window.confirm("Close without saving this card?")) return;
      dlg.close();
    } else if (a === "manual") { card.tees = [newTee("")]; note = "Copy each number from the card."; drawReview(); }
    else if (a === "add-tee") { card.tees.push(newTee("")); card.checked = false; drawReview(); }
    else if (a === "drop-tee") {
      if (card.tees[t].yardages.some(Boolean) && !window.confirm("Remove the " + (card.tees[t].name || "unnamed") + " tee?")) return;
      card.tees.splice(t, 1); drawReview();
    } else if (a === "nine") {
      for (var h = 0; h < 9; h++) {
        card.pars[h + 9] = card.pars[h];
        card.tees.forEach(function (x) { x.yardages[h + 9] = x.yardages[h]; });
      }
      drawReview();
    } else if (a === "share") share();
    else if (a === "local") {
      var p = payload();
      p.id = "custom-" + window.GolfCourses.slugify(p.name) + "-" + Date.now().toString(36);
      p.osmRef = null;
      finish(p, "is saved on this phone.");
    } else if (a === "play") { var id = b.dataset.id; dlg.close(); App.openCourse(id); }
    else if (a === "use-existing") finish(drawExists.course, "is ready on this phone.");
    else if (a === "replace") { card.replaceId = drawExists.course.id; drawReview(); share(); }
    else if (a === "back") drawReview();
  }

  window.GolfScan = { open: open };
})();
