/* Hanced Lashes and Brows — site script (no build step). 3D builder lives in lashes.js. */
(function () {
"use strict";
var D = document, R = D.documentElement, W = window;
var BP = 900; // the one breakpoint, same as site.css
var phone = function () { return W.innerWidth <= BP; };
var $ = function (s, c) { return (c || D).querySelector(s); };
var $$ = function (s, c) { return Array.prototype.slice.call((c || D).querySelectorAll(s)); };
var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
var smooth = function (a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
var WA = "27686806189";

/* ---------------- shared data: her price list of 1 Oct 2025 ---------------- */
var SETS = {
  classic: { name: "Classic", rt: "One extension on each natural lash", full: 600, f2: 285, f3: 335 },
  hybrid:  { name: "Hybrid",  rt: "Classics mixed with light fans for texture", full: 650, f2: 315, f3: 375 },
  volume:  { name: "Volume",  rt: "Handmade fans on every lash, full and soft", full: 750, f2: 335, f3: 395 }
};
var EXTRAS = [
  { k: "lift",    name: "Lash lift", rt: "Your own lashes curled from the root and tinted", price: 390, glyph: "lift" },
  { k: "lami",    name: "Brow lamination", rt: "Brow hairs set upward, fuller and groomed", price: 400, glyph: "lami" },
  { k: "combo",   name: "Lash lift + brow lamination", rt: "The combo, with Bronsun tint, brow wax and Olaplex No.7", price: 630, glyph: "combo" },
  { k: "waxtint", name: "Brow wax & tint", rt: "Shaped and tinted to frame the face", price: 190, glyph: "brow" },
  { k: "wax",     name: "Brow wax", rt: "Shape only", price: 110, glyph: "brow" },
  { k: "removal", name: "Lash removal", rt: "Extensions taken off safely", price: 110, glyph: "removal" }
];
var SVC = {
  full:    { name: "Full set", short: "Full set" },
  fill:    { name: "Fill", short: "Fill" },
  lift:    { name: "Lash lift and tint", short: "Lash lift", price: 390 },
  lami:    { name: "Brow lamination", short: "Brow lami", price: 400 },
  combo:   { name: "Lash lift and brow lamination combo", short: "Combo", price: 630 },
  waxtint: { name: "Brow wax and tint", short: "Wax & tint", price: 190 }
};
var LOOKS = { natural: ["Natural", "Even length"], doll: ["Doll", "Longest at the centre"], cateye: ["Cat-eye", "Longer to the outer corner"], wispy: ["Wispy", "Spikes through the set"] };
var CURLS = { C: ["C curl", "Soft lift"], CC: ["CC curl", "Lifted"], D: ["D curl", "Most lift"] };
var COLOURS = { black: ["Black", "Classic dark line"], brown: ["Brown", "Softer on fair or mature skin"], colour: ["Colour set", "Pink and plum through it"] };
var look = { svc: "full", set: "hybrid", fill: "f3", look: "wispy", curl: "D", colour: "black", day: "Thursday", time: "Afternoon", mode: "after", view: "front" };
var listeners = [];
W.HANCED = { look: look, SETS: SETS, SVC: SVC, onLook: function (f) { listeners.push(f); f(look, false); }, ready: [] };

/* ---------------- lash drawing helpers (SVG) ---------------- */
function taper(pts, w0) { // centreline points -> filled tapered path
  var L = [], Rr = [], n = pts.length;
  for (var i = 0; i < n; i++) {
    var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    var dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1, w = w0 * Math.pow(1 - i / (n - 1), 0.9);
    L.push([pts[i][0] - dy / m * w, pts[i][1] + dx / m * w]); Rr.push([pts[i][0] + dy / m * w, pts[i][1] - dx / m * w]);
  }
  var f = function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); };
  return "M" + L.map(f).join("L") + "L" + Rr.reverse().map(f).join("L") + "Z";
}
function lashCurve(x, y, ang, len, curl, steps) { // quadratic curve from base, bending by curl
  var pts = [], ca = Math.cos(ang), sa = Math.sin(ang);
  for (var i = 0; i <= steps; i++) {
    var t = i / steps, u = t * len, v = curl * len * t * t;
    pts.push([x + ca * u - sa * v, y + sa * u + ca * v]);
  }
  return pts;
}
var rnd = (function () { var s = 7; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })();
function stripSVG(style) {
  var w = 600, h = 64, n = 44, p = '<svg viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><path class="band" d="M14 52Q300 64 586 52"/>';
  for (var i = 0; i < n; i++) {
    var u = i / (n - 1), x = 20 + u * 560, y = 52 + 12 * 4 * u * (1 - u) * 0.9 - 2;
    var fan = style === "classic" ? 1 : style === "hybrid" ? (i % 2 ? 3 : 1) : 5;
    var base = 30 + 8 * Math.sin(u * Math.PI);
    for (var f = 0; f < fan; f++) {
      var spread = fan === 1 ? 0 : (f / (fan - 1) - 0.5) * 0.5;
      var ang = -Math.PI / 2 + (u - 0.5) * 0.5 + spread + (rnd() - 0.5) * 0.06;
      var len = base * (fan > 1 ? 0.92 + rnd() * 0.1 : 1);
      var wid = fan === 1 ? 1.7 : fan === 3 ? 1.1 : 0.8;
      p += '<path class="l" d="' + taper(lashCurve(x, y, ang, len, 0.35, 8), wid) + '"/>';
    }
  }
  return p + "</svg>";
}
function glyph(k) {
  var d = {
    lift: "M8 30Q8 10 20 6M16 30Q16 12 28 8M24 30Q24 13 36 9M32 30Q33 14 44 11M4 30H52",
    lami: "M6 26Q28 6 50 20M10 24L9 14M16 20L15 10M22 17L22 7M28 15L29 5M34 15L36 6M40 16L43 8M46 18L49 11",
    combo: "M6 18Q28 2 50 14M12 16L11 9M20 13L20 6M28 11L29 4M36 11L38 5M44 13L47 7M10 34Q10 24 18 21M20 34Q20 24 28 21M30 34Q31 25 38 22M6 34H44",
    brow: "M6 24Q24 8 50 18M8 24L12 20M14 21L18 17M20 18L25 14M27 16L32 13M34 15L39 13M41 16L46 15",
    removal: "M6 28H50M12 28Q10 18 14 12M20 28Q19 18 23 12M28 28Q28 18 32 12M40 8L48 16M48 8L40 16"
  }[k];
  return '<svg class="mini" viewBox="0 0 56 36" aria-hidden="true"><path d="' + d + '"/></svg>';
}
function money(v) { return "R" + (Math.round(v * 100) / 100).toFixed(v % 1 ? 2 : 0); }

/* ---------------- price tray ---------------- */
var tray = $("#tray"), tray2 = $("#tray2"), perWeek = false;
Object.keys(SETS).forEach(function (k) {
  var s = SETS[k], row = D.createElement("div");
  row.className = "strip";
  row.innerHTML = '<div class="strip-name"><b>' + s.name + "</b><small>" + s.rt + '</small></div><div class="strip-lashes">' + stripSVG(k) + "</div>" +
    '<p class="cell"><small>Full set</small><b>' + money(s.full) + '</b><em></em></p>' +
    '<p class="cell" data-fill="2" data-v="' + s.f2 + '"><small>2-week fill</small><b>' + money(s.f2) + "</b><em></em></p>" +
    '<p class="cell" data-fill="3" data-v="' + s.f3 + '"><small>3-week fill</small><b>' + money(s.f3) + "</b><em></em></p>" +
    '<button type="button" class="btn" data-preset="full:' + k + '">Design this set</button>';
  tray.appendChild(row);
});
EXTRAS.forEach(function (e) {
  var row = D.createElement("div"), can = { lift: "lift", lami: "lami", combo: "combo", waxtint: "waxtint" }[e.k];
  row.className = "strip";
  row.innerHTML = '<div class="strip-name"><b>' + e.name + "</b><small>" + e.rt + '</small></div><div class="strip-lashes">' + glyph(e.glyph) + "</div>" +
    '<p class="cell"><small>Price</small><b>' + money(e.price) + "</b><em></em></p>" +
    (can ? '<button type="button" class="btn" data-preset="' + can + '">Design this</button>' : '<a class="btn" href="https://wa.me/' + WA + "?text=" + encodeURIComponent("Hi Cav, I'd like to book a " + e.name.toLowerCase() + ". Do you have a gap?") + '" target="_blank" rel="noopener">Ask on WhatsApp</a>');
  tray2.appendChild(row);
});
function renderWeek() {
  $$(".cell[data-fill]").forEach(function (c) {
    var v = +c.dataset.v, wk = +c.dataset.fill;
    c.querySelector("b").textContent = perWeek ? money(v / wk) : money(v);
    c.querySelector("em").textContent = perWeek ? "a week" : "";
  });
}
$$("[data-pw]").forEach(function (b) {
  b.addEventListener("click", function () {
    perWeek = b.dataset.pw === "1";
    $$("[data-pw]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    renderWeek();
  });
});
D.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-preset]");
  if (!b) return;
  var p = b.dataset.preset.split(":");
  look.svc = p[0]; if (p[1]) look.set = p[1];
  syncInputs(); update(true);
  glideTo($("#design"));
});

/* ---------------- builder UI ---------------- */
function svgSet(k) { return stripSVG(k).replace('preserveAspectRatio="xMidYMid meet"', 'preserveAspectRatio="none"'); }
function cards(id, key, entries) {
  var box = D.getElementById(id);
  entries.forEach(function (en) {
    var w = D.createElement("div"); w.className = "opt";
    w.innerHTML = '<input type="radio" name="' + key + '" id="' + id + "-" + en[0] + '" value="' + en[0] + '"><label for="' + id + "-" + en[0] + '">' + (en[3] || "") + "<b>" + en[1] + "</b><small>" + en[2] + "</small></label>";
    w.querySelector("input").addEventListener("change", function () { look[key] = en[0]; update(true); });
    box.appendChild(w);
  });
}
cards("o-svc", "svc", [["full", "Full set", "From R600"], ["fill", "Fill", "From R285"], ["lift", "Lash lift", "R390, tint included"], ["lami", "Brow lamination", "R400"], ["combo", "Lift + lamination", "R630"], ["waxtint", "Brow wax & tint", "R190"]]);
cards("o-set", "set", Object.keys(SETS).map(function (k) { return [k, SETS[k].name, money(SETS[k].full) + " full set", svgSet(k)]; }));
cards("o-fill", "fill", [["f2", "2 weeks", "Smaller top-up"], ["f3", "3 weeks", "Bigger top-up"]]);
cards("o-look", "look", Object.keys(LOOKS).map(function (k) { return [k, LOOKS[k][0], LOOKS[k][1]]; }));
cards("o-curl", "curl", Object.keys(CURLS).map(function (k) { return [k, CURLS[k][0], CURLS[k][1]]; }));
cards("o-colour", "colour", Object.keys(COLOURS).map(function (k) { return [k, COLOURS[k][0], COLOURS[k][1]]; }));
function pills(id, key, vals) {
  var box = D.getElementById(id);
  vals.forEach(function (v) {
    var iid = id + "-" + v[0], i = D.createElement("input"), lb = D.createElement("label");
    i.type = "radio"; i.name = key; i.id = iid; i.value = v[0];
    i.addEventListener("change", function () { look[key] = v[0]; update(false); });
    lb.htmlFor = iid; lb.textContent = v[1]; box.append(i, lb);
  });
}
pills("o-day", "day", ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map(function (d) { return [d, d.slice(0, 3)]; }));
pills("o-time", "time", [["Morning", "Morning"], ["Midday", "Midday"], ["Afternoon", "Afternoon"]]);
function syncInputs() {
  ["svc", "set", "fill", "look", "curl", "colour", "day", "time"].forEach(function (k) {
    var i = D.querySelector('input[name="' + k + '"][value="' + look[k] + '"]'); if (i) i.checked = true;
  });
}
function priceOf() {
  if (look.svc === "full") return SETS[look.set].full;
  if (look.svc === "fill") return SETS[look.set][look.fill];
  return SVC[look.svc].price;
}
function nameOf() {
  if (look.svc === "full") return SETS[look.set].name + " full set";
  if (look.svc === "fill") return (look.fill === "f2" ? "2-week " : "3-week ") + SETS[look.set].name.toLowerCase() + " fill";
  return SVC[look.svc].name;
}
function update(visual) {
  var full = look.svc === "full", fill = look.svc === "fill";
  $("#st-set").hidden = !(full || fill);
  $("#st-fill").hidden = !fill;
  ["#st-look", "#st-curl", "#st-colour"].forEach(function (s) { $(s).hidden = !full; });
  var n = 1; $$(".builder .step").forEach(function (st) { if (!st.hidden) st.querySelector("legend b").textContent = n++; });
  var price = priceOf(), name = nameOf();
  var detail = full ? " (" + LOOKS[look.look][0].toLowerCase() + " look, " + look.curl + " curl, " + (look.colour === "colour" ? "a colour set" : look.colour) + ")" : "";
  var when = look.time === "Midday" ? "around midday" : "in the " + look.time.toLowerCase();
  var art = /^[aeiou]/i.test(name) ? "an " : "a ";
  var m = "Hi Cav, I'd like to book " + art + name.charAt(0).toLowerCase() + name.slice(1) + detail + ". Your price list says " + money(price) +
    (look.colour === "colour" && full ? " (I know colour can change that)" : "") + ". " + look.day + " " + when + " would suit me. Do you have a gap?";
  $("#msg").textContent = m;
  $("#sumPrice").textContent = money(price) + " · " + name;
  $("#wa").href = "https://wa.me/" + WA + "?text=" + encodeURIComponent(m);
  var tags = ['<span class="tag main">' + name + "</span>"];
  if (full) tags.push('<span class="tag">' + LOOKS[look.look][0] + '</span><span class="tag">' + look.curl + ' curl</span><span class="tag">' + COLOURS[look.colour][0] + "</span>");
  $("#readout").innerHTML = tags.join("");
  listeners.forEach(function (f) { f(look, visual); });
}
syncInputs(); update(false);
$$("[data-mode]").forEach(function (b) { b.addEventListener("click", function () { look.mode = b.dataset.mode; $$("[data-mode]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); update(true); }); });
$$("[data-view]").forEach(function (b) { b.addEventListener("click", function () { look.view = b.dataset.view; $$("[data-view]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); update(true); }); });
$("#copy").addEventListener("click", function () {
  var cb = this, m = $("#msg").textContent, done = function (t) { cb.textContent = t; setTimeout(function () { cb.textContent = "Copy the message"; }, 1600); };
  var sel = function () { var r = D.createRange(); r.selectNodeContents($("#msg")); var s = getSelection(); s.removeAllRanges(); s.addRange(r); done("Selected, now copy"); };
  try { navigator.clipboard.writeText(m).then(function () { done("Copied"); }, sel); } catch (e) { sel(); }
});

/* ---------------- archives: each eye opens while its photo is in view and closes as it leaves (Arne, 4 Dec) ---------------- */
var track = $(".row-track");
if ("IntersectionObserver" in W) {
  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle("is-open", e.intersectionRatio >= 0.6); }); }, { threshold: [0, 0.6, 1] });
  $$(".eye").forEach(function (e) { io.observe(e); });
} else $$(".eye").forEach(function (e) { e.classList.add("is-open"); });
// mouse: drag the row sideways (touch already swipes natively); snap resumes on release
(function () {
  var down = null;
  track.addEventListener("pointerdown", function (e) { if (e.pointerType !== "mouse") return; down = { x: e.clientX, s: track.scrollLeft, moved: false }; track.style.scrollSnapType = "none"; });
  W.addEventListener("pointermove", function (e) { if (!down) return; var dx = e.clientX - down.x; if (Math.abs(dx) > 4) down.moved = true; track.scrollLeft = down.s - dx; });
  W.addEventListener("pointerup", function () { if (!down) return; var moved = down.moved; down = null; track.style.scrollSnapType = ""; track._dragged = moved; setTimeout(function () { track._dragged = false; }, 0);
    if (moved) { var w = $(".eye", track).getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || 24); track.scrollTo({ left: Math.round(track.scrollLeft / w) * w, behavior: "smooth" }); } });
  track.addEventListener("click", function (e) { if (track._dragged) { e.preventDefault(); e.stopPropagation(); } }, true);
  track.addEventListener("dragstart", function (e) { e.preventDefault(); });
})();

/* ---------------- before / after with the spoolie ---------------- */
(function () {
  var st = $(".ba-stage"), rg = $("#baRange"), br = $(".sp-bristles"), g = "";
  for (var i = 0; i < 34; i++) { var y = 14 + i * 5.4, w = 9 + 5 * Math.sin(i / 33 * Math.PI); g += '<line x1="' + (20 - w) + '" y1="' + y + '" x2="' + (20 + w) + '" y2="' + (y - 2) + '"/>'; }
  br.innerHTML = g;
  var x = 30, drag = false, last = 0;
  function set(v, fromRange) {
    var dv = v - x; x = clamp(v, 0, 100); st.style.setProperty("--x", x + "%"); if (!fromRange) rg.value = Math.round(x);
    br.style.transform = "skewY(" + clamp(dv * 2.4, -14, 14) + "deg)"; clearTimeout(last); last = setTimeout(function () { br.style.transform = ""; }, 140);
  }
  function at(e) { var r = st.getBoundingClientRect(); return (e.clientX - r.left) / r.width * 100; }
  st.addEventListener("pointerdown", function (e) { drag = true; st.setPointerCapture(e.pointerId); set(at(e)); });
  st.addEventListener("pointermove", function (e) { if (drag) set(at(e)); });
  st.addEventListener("pointerup", function () { drag = false; });
  st.addEventListener("pointercancel", function () { drag = false; });
  rg.addEventListener("input", function () { set(+rg.value, true); });
})();

/* ---------------- hours: live open / closed (SA time) ---------------- */
(function () {
  var p = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Johannesburg", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  var g = function (t) { return p.filter(function (x) { return x.type === t; })[0].value; };
  var di = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(g("weekday")), t = +g("hour") * 60 + +g("minute");
  var rows = $$("#hours tr"); if (rows[di]) rows[di].className = "today";
  var open = di < 5 && t >= 540 && t < 1020, next;
  if (open) next = "Open now · until 17:00";
  else if (di < 5 && t < 540) next = "Closed · opens today at 9:00";
  else next = "Closed · opens " + (di >= 4 ? "Monday" : "tomorrow") + " at 9:00";
  $("#status i").className = open ? "on" : ""; $("#status span").textContent = next;
})();

/* ---------------- map: tap to load ---------------- */
$("#mapBtn").addEventListener("click", function () {
  var f = D.createElement("iframe");
  f.title = "Map: Hanced Lashes and Brows, 104 Meade Street, George";
  f.src = "https://www.google.com/maps?q=Hanced+Lashes+and+Brows,+104+Meade+Street,+George&output=embed";
  f.loading = "lazy"; f.referrerPolicy = "no-referrer-when-downgrade";
  $("#mapBox").replaceChildren(f);
});

/* ---------------- phone menu: lays over the page, animates both ways ---------------- */
var menuBtn = $(".menu-btn"), sheet = $("#sheet");
function menu(open) {
  R.classList.toggle("is-menu-open", open);
  menuBtn.setAttribute("aria-expanded", String(open));
  $(".menu-word").textContent = open ? "Close" : "Menu";
  if (open) sheet.removeAttribute("inert"); else sheet.setAttribute("inert", "");
}
menuBtn.addEventListener("click", function () { menu(!R.classList.contains("is-menu-open")); });
D.addEventListener("keydown", function (e) { if (e.key === "Escape" && R.classList.contains("is-menu-open")) { menu(false); menuBtn.focus(); } });

/* ---------------- glide to in-page links ---------------- */
var glide = null;
function glideTo(el) {
  if (!el) return;
  var bar = $(".bar").offsetHeight, start = W.scrollY, end = el.getBoundingClientRect().top + start - bar - 8;
  if (el.id === "top") end = 0;
  var dist = end - start, dur = clamp(Math.abs(dist) / 2.6, 560, 900), t0 = performance.now();
  cancelGlide();
  function step(now) {
    var t = clamp((now - t0) / dur, 0, 1), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    W.scrollTo({ top: start + dist * e, behavior: "instant" });
    if (t < 1) glide = requestAnimationFrame(step);
    else { glide = null; el.setAttribute("tabindex", "-1"); el.focus({ preventScroll: true }); }
  }
  glide = requestAnimationFrame(step);
}
function cancelGlide() { if (glide) { cancelAnimationFrame(glide); glide = null; } }
["wheel", "touchstart", "keydown"].forEach(function (ev) { W.addEventListener(ev, cancelGlide, { passive: true }); });
D.addEventListener("click", function (e) {
  var a = e.target.closest && e.target.closest('a[href^="#"]');
  if (!a || a.getAttribute("href").length < 2) return;
  var el = D.getElementById(a.getAttribute("href").slice(1)); if (!el) return;
  e.preventDefault(); menu(false); glideTo(el === $("#main") ? el : el);
});

/* ---------------- day / night: a blink ---------------- */
var lidG = $(".lid-lashes"), lp = "";
for (var i = 0; i < 70; i++) { var u = i / 69, x = u * 1000, y = 40 + 110 * u * (1 - u) * 0.98 - 1; lp += '<path d="M' + x.toFixed(0) + " " + y.toFixed(0) + "q" + ((u - .5) * 14).toFixed(0) + " 18 " + ((u - .5) * 30).toFixed(0) + ' 26"/>'; }
lidG.innerHTML = lp;
var blinkEl = $(".blink"), blinking = false;
function applyTheme(t) {
  R.setAttribute("data-theme", t);
  $$("[data-set-theme]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.setTheme === t)); });
  $('meta[name="theme-color"]').setAttribute("content", t === "night" ? "#1a0a18" : "#fbf3f6");
  try { localStorage.setItem("hanced-theme", t); } catch (e) {}
  W.dispatchEvent(new CustomEvent("hanced:theme", { detail: t }));
}
function blinkTo(t) {
  if (blinking || R.getAttribute("data-theme") === t) return;
  blinking = true; blinkEl.classList.add("is-on");
  var top = $(".lid-top"), bot = $(".lid-bottom");
  var close = [{ transform: "translateY(-102%)" }, { transform: "translateY(0)" }], closeB = [{ transform: "translateY(102%)" }, { transform: "translateY(0)" }];
  var o = { duration: 300, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" };
  top.animate(close, o); var a = bot.animate(closeB, o);
  a.onfinish = function () {
    applyTheme(t);
    setTimeout(function () {
      var o2 = { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" };
      top.animate(close.slice().reverse(), o2); var b = bot.animate(closeB.slice().reverse(), o2);
      b.onfinish = function () { blinkEl.classList.remove("is-on"); blinking = false; };
    }, 90);
  };
}
$$("[data-set-theme]").forEach(function (b) { b.addEventListener("click", function () { blinkTo(b.dataset.setTheme); }); });
applyTheme(R.getAttribute("data-theme"));

/* ---------------- header gauge: lash lengths 8 to 14 mm ---------------- */
function gauge() {
  var s = $(".gauge-ticks"), w = W.innerWidth, n = Math.round(w / 9), g = "";
  s.setAttribute("viewBox", "0 0 " + w + " 10");
  for (var i = 0; i <= n; i++) { var x = i / n * w, major = i % 10 === 0; g += '<line x1="' + x.toFixed(1) + '" y1="0" x2="' + x.toFixed(1) + '" y2="' + (major ? 6 : 3) + '"/>'; }
  s.innerHTML = g;
}
gauge();

/* ---------------- one scroll loop: read all, then write ---------------- */
var strings = $$(".string"), spyLinks = $$("[data-spy]"), spyIds = ["work", "prices", "design", "studio", "visit"];
var spySecs = spyIds.map(function (id) { return D.getElementById(id); });
var heads = $$("main section .head, .ba, .tray, .summary, .craft-steps, .quotes, .visit-copy, .map-box, .card-wrap");
heads.forEach(function (h) { h.classList.add("rise"); });
var riseIO = "IntersectionObserver" in W ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("is-in"); riseIO.unobserve(e.target); } }); }, { rootMargin: "0px 0px -8% 0px" }) : null;
heads.forEach(function (h) { riseIO ? riseIO.observe(h) : h.classList.add("is-in"); });
var state = { y: -1, vh: 0, dh: 0 }, ticking = false;
function frame() {
  ticking = false;
  var y = W.scrollY, vh = W.innerHeight, dh = R.scrollHeight;
  var sr = strings.map(function (s) { return s.getBoundingClientRect().top; });
  var spyTop = spySecs.map(function (s) { return s.getBoundingClientRect().top; });
  // writes
  $(".gauge-fill").style.transform = "scaleX(" + clamp(y / Math.max(1, dh - vh), 0, 1).toFixed(4) + ")";
  strings.forEach(function (s, i) {
    var top = sr[i]; if (top > vh + 100 || top < -200) return;
    var p = clamp((vh * 0.95 - top) / (vh * 0.6), 0, 1);
    var draw = smooth(0, 0.45, p), taut = smooth(0.3, 0.62, p), after = p > 0.62 ? p - 0.62 : 0;
    var sag = 34 * (1 - taut) + (after ? 14 * Math.exp(-after * 9) * Math.sin(after * 55) : 0);
    var line = s.querySelector(".string-line"), dust = s.querySelector(".string-dust");
    line.setAttribute("d", "M0 40Q500 " + (40 + sag).toFixed(1) + " 1000 40");
    line.style.strokeDasharray = (draw * 1100).toFixed(0) + " 2000";
    line.style.opacity = (1 - 0.65 * smooth(0.62, 0.95, p)).toFixed(3);
    dust.style.opacity = (0.32 * smooth(0.58, 0.75, p)).toFixed(3);
  });
  var cur = -1; spyTop.forEach(function (t, i) { if (t < vh * 0.42) cur = i; });
  spyLinks.forEach(function (a) { var on = cur >= 0 && a.dataset.spy === spyIds[cur]; if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
  state.y = y; state.vh = vh;
  if (W.HANCED.tint) W.HANCED.tint.scroll = y / Math.max(1, dh - vh);
}
function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
W.addEventListener("scroll", onScroll, { passive: true });
W.addEventListener("resize", function () { gauge(); onScroll(); });
frame();

/* ---------------- live tint background (half-res shader) ---------------- */
(function () {
  var cv = $("#tint"), gl = cv.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: "low-power" });
  if (!gl) { cv.style.display = "none"; return; }
  var hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision > 0 ? "highp" : "mediump";
  var vs = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  var fs = "precision " + hp + " float;uniform vec2 r;uniform float t,s,n;" +
    // sin-free hash and value noise (Mali-safe)
    "float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}" +
    "float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}" +
    "float fb(vec2 p){float a=.5,v=0.;for(int i=0;i<4;i++){v+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}" +
    "void main(){vec2 uv=gl_FragCoord.xy/r;vec2 p=uv*vec2(r.x/r.y,1.)*1.6;p.y-=s*2.2;float tt=t*.035;" +
    "vec2 q=vec2(fb(p+tt),fb(p+vec2(5.2,1.3)-tt));vec2 w=vec2(fb(p+3.*q+vec2(1.7,9.2)+tt*.7),fb(p+3.*q+vec2(8.3,2.8)-tt*.6));float f=fb(p+2.5*w);" +
    "vec3 d0=vec3(.984,.953,.965),d1=vec3(.957,.851,.902),d2=vec3(.910,.745,.835);" +
    "vec3 n0=vec3(.102,.039,.094),n1=vec3(.180,.063,.160),n2=vec3(.330,.090,.250);" +
    "vec3 a=mix(d0,n0,n),b=mix(d1,n1,n),c=mix(d2,n2,n);" +
    "vec3 col=mix(a,b,smoothstep(.35,.75,f));col=mix(col,c,smoothstep(.62,.95,f*w.x*1.6)*.55);" +
    "col+= (h(gl_FragCoord.xy+fract(t)*91.)-.5)*.018;gl_FragColor=vec4(col,1.);}";
  function sh(type, src) { var o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; }
  var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { cv.style.display = "none"; return; }
  gl.useProgram(pr);
  var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  var ur = gl.getUniformLocation(pr, "r"), ut = gl.getUniformLocation(pr, "t"), us = gl.getUniformLocation(pr, "s"), un = gl.getUniformLocation(pr, "n");
  var T = W.HANCED.tint = { scroll: 0, paused: false, night: R.getAttribute("data-theme") === "night" ? 1 : 0, lost: false };
  var nCur = T.night, sCur = 0, last = 0, t0 = performance.now(), cw = 0, ch = 0;
  function size() { var s = 0.5, w = Math.round(W.innerWidth * s), h = Math.round(W.innerHeight * s); if (w !== cw || h !== ch) { cw = cv.width = w; ch = cv.height = h; gl.viewport(0, 0, w, h); } }
  W.addEventListener("hanced:theme", function (e) { T.night = e.detail === "night" ? 1 : 0; });
  cv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); T.lost = true; cv.style.display = "none"; });
  function loop(now) {
    requestAnimationFrame(loop);
    if (T.lost || D.hidden || T.paused || R.getAttribute("data-tier") === "low") return;
    if (now - last < 33) return; // ~30 fps is plenty for a slow pigment
    var dt = Math.min(0.1, (now - last) / 1000); last = now; size();
    nCur += (T.night - nCur) * Math.min(1, dt * 6); sCur += (T.scroll - sCur) * Math.min(1, dt * 4);
    gl.uniform2f(ur, cw, ch); gl.uniform1f(ut, ((now - t0) / 1000) % 1000); gl.uniform1f(us, sCur); gl.uniform1f(un, nCur);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  requestAnimationFrame(loop);
})();

/* ---------------- hero lash map: drawn onto her photo after the loader ---------------- */
function drawMap() {
  var path = $(".map-line"), zones = $(".map-zones"), L = path.getTotalLength(), marks = [8, 9, 10, 11, 12], g = "";
  // map points along the real lash line, inner corner (right) to outer corner (left)
  var labels = [], box = path.ownerSVGElement.getBoundingClientRect(), sc = Math.max(box.width, box.height) / 1000 || 1;
  var xmin = 500 - box.width / (2 * sc) + 40; // left edge of the visible (sliced) photo, in map units, plus a margin
  marks.forEach(function (mm, i) {
    var pt = path.getPointAtLength(L * (0.08 + i * 0.21)), pt2 = path.getPointAtLength(Math.min(L, L * (0.08 + i * 0.21) + 4));
    var dx = pt2.x - pt.x, dy = pt2.y - pt.y, m = Math.hypot(dx, dy) || 1, nx = dy / m, ny = -dx / m; // normal (points up-left, away from the eye)
    if (ny > 0) { nx = -nx; ny = -ny; }
    // keep each label >= ~16 px from the photo edge: shorten the tick when it would run off the left
    var r = nx < 0 ? Math.max(60, Math.min(250, (pt.x - xmin - 30) / -nx)) : 250;
    g += '<line x1="' + (pt.x - nx * 18).toFixed(0) + '" y1="' + (pt.y - ny * 18).toFixed(0) + '" x2="' + (pt.x + nx * (r - 40)).toFixed(0) + '" y2="' + (pt.y + ny * (r - 40)).toFixed(0) + '"/>';
    labels.push('<text x="' + (pt.x + nx * r - 14).toFixed(0) + '" y="' + (pt.y + ny * r + 12).toFixed(0) + '">' + mm + "</text>");
  });
  zones.innerHTML = g + labels.join("") + '<text class="mm" x="60" y="80">LASH MAP · MM</text>';
  path.style.strokeDasharray = L; path.style.strokeDashoffset = L;
  var items = $$("line, text", zones);
  path.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 1400, easing: "cubic-bezier(.6,.1,.2,1)", fill: "forwards", delay: 300 });
  items.forEach(function (el, i) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 900 + i * 110, fill: "forwards" }); });
  var hold = 1600 + items.length * 110 + 2400;
  setTimeout(function () {
    [path].concat(items).forEach(function (el) { el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, easing: "ease", fill: "forwards" }); });
  }, hold);
}

/* ---------------- loader: lashes placed one by one; opens like an eye ---------------- */
(function () {
  var cv = $("#loaderCanvas"), ctx = cv.getContext("2d"), pctEl = $("#loaderPct"), loader = $("#loader");
  var dpr = Math.min(W.devicePixelRatio || 1, 2), cw, ch;
  var logo = new Image(); logo.src = "img/logo-word.png";
  var grain = D.createElement("canvas"); grain.width = grain.height = 160;
  (function () { var g = grain.getContext("2d"), im = g.createImageData(160, 160); for (var i = 0; i < im.data.length; i += 4) { var v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 22; } g.putImageData(im, 0, 0); })();
  var tinted = null;
  function tint() { if (!logo.complete || !logo.naturalWidth) return null; var c = D.createElement("canvas"); c.width = logo.naturalWidth; c.height = logo.naturalHeight; var g = c.getContext("2d"); g.drawImage(logo, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = night() ? "#f0b2d8" : "#5b1f55"; g.fillRect(0, 0, c.width, c.height); return c; }
  function night() { return R.getAttribute("data-theme") === "night"; }
  function size() { cw = W.innerWidth; ch = W.innerHeight; cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
  size(); W.addEventListener("resize", size);
  var N = 64, seeds = []; for (var i = 0; i < N; i++) seeds.push([Math.random(), Math.random(), Math.random()]);
  function lidY(u, cx, cy, half) { return cy + half * 0.22 * (1 - Math.pow(2 * u - 1, 2)); }
  function scene(prog, open, now) {
    var n = night();
    var bg = ctx.createLinearGradient(0, 0, 0, ch); bg.addColorStop(0, n ? "#24101f" : "#fbf3f6"); bg.addColorStop(1, n ? "#140812" : "#f3dde8");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, cw, ch);
    // warm ring-light bloom drifting slowly
    var bx = cw * (0.5 + 0.08 * Math.sin(now / 2600)), by = ch * (0.38 + 0.04 * Math.cos(now / 3100));
    var bl = ctx.createRadialGradient(bx, by, 0, bx, by, Math.max(cw, ch) * 0.6);
    bl.addColorStop(0, n ? "rgba(255,110,180,.28)" : "rgba(255,255,255,.95)"); bl.addColorStop(0.45, n ? "rgba(140,40,110,.12)" : "rgba(246,200,222,.35)"); bl.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bl; ctx.fillRect(0, 0, cw, ch);
    // logo
    var lw = Math.min(cw * 0.62, 420), lh = lw * 521 / 1297, cx = cw / 2, cy = ch * 0.46;
    if (!tinted) tinted = tint();
    if (tinted) ctx.drawImage(tinted, cx - lw / 2, cy - lh - lw * 0.12, lw, lh);
    // lash line with lashes placed one by one (count = % loaded); curl lifts as the eye opens
    var half = Math.min(cw * 0.36, 260), placed = prog * N;
    ctx.lineCap = "round";
    ctx.strokeStyle = n ? "rgba(240,178,216,.5)" : "rgba(91,31,85,.35)"; ctx.lineWidth = 1.4;
    ctx.beginPath(); for (var k = 0; k <= 40; k++) { var uu = k / 40, x0 = cx - half + uu * half * 2; ctx.lineTo(x0, lidY(uu, cx, cy, half)); } ctx.stroke();
    for (var i = 0; i < N; i++) {
      var a = clamp(placed - i, 0, 1); if (a <= 0) break;
      var u = i / (N - 1), s = seeds[i], x = cx - half + u * half * 2, y = lidY(u, cx, cy, half);
      var len = half * (0.16 + 0.12 * Math.sin(u * Math.PI) + 0.05 * u) * (0.9 + s[0] * 0.2) * (0.6 + 0.4 * a);
      var down = 1 - open * 2; // closed eye: lashes hang down; opening flips them up
      var ang = Math.PI / 2 * down + (u - 0.5) * 0.9 * (down >= 0 ? -1 : 1) + (s[1] - 0.5) * 0.12;
      var pts = lashCurve(x, y, ang, len, -0.42 * down, 10);
      ctx.fillStyle = n ? "rgba(255,226,242," + (0.9 * a) + ")" : "rgba(26,14,22," + (0.92 * a) + ")";
      ctx.beginPath(); var d = taper(pts, 1.5 + s[2] * 0.6).replace(/[MLZ]/g, function (m) { return " " + m + " "; }).trim().split(/\s+/);
      for (var j = 0; j < d.length; j++) { if (d[j] === "M") { ctx.moveTo(+d[j + 1], +d[j + 2]); j += 2; } else if (d[j] === "L") { ctx.lineTo(+d[j + 1], +d[j + 2]); j += 2; } }
      ctx.closePath(); ctx.fill();
    }
    // grain with a slow drift
    ctx.globalAlpha = n ? 0.5 : 0.7; ctx.fillStyle = ctx.createPattern(grain, "repeat");
    ctx.save(); ctx.translate((now / 40) % 160, (now / 55) % 160); ctx.fillRect(-160, -160, cw + 320, ch + 320); ctx.restore(); ctx.globalAlpha = 1;
    return { cx: cx, cy: cy, half: half };
  }
  // what the page needs before it lets you in
  var tasks = [], doneN = 0, real = 0, shown = 0, t0 = performance.now(), finished = false;
  function track(p) { tasks.push(p); p.then(tick, tick); }
  function tick() { doneN++; real = doneN / tasks.length; }
  var imgs = $$("img").filter(function (im) { return im.getAttribute("src"); }); // never wait on an <img> with no src
  imgs.forEach(function (im) {
    im.loading = "eager";
    track(new Promise(function (res) {
      var cap = setTimeout(res, 15000);
      var go = function () { (im.decode ? im.decode() : Promise.resolve()).then(res, res).then(function () { clearTimeout(cap); }); };
      if (im.complete && im.naturalWidth) go(); else { im.addEventListener("load", go, { once: true }); im.addEventListener("error", res, { once: true }); }
    }));
  });
  track(new Promise(function (res) { logo.complete ? res() : (logo.onload = logo.onerror = res); }));
  if (D.fonts && D.fonts.ready) track(D.fonts.ready);
  track(new Promise(function (res) { // the 3D builder compiles its scene first
    var cap = setTimeout(res, 20000);
    W.addEventListener("hanced:3d-ready", function () { clearTimeout(cap); res(); }, { once: true });
  }));
  var openT = 0, probe = [], lastNow = 0;
  function draw(now) {
    if (finished) return;
    requestAnimationFrame(draw);
    var el = now - t0;
    if (el > 60000) real = 1; // safety net for broken connections only
    var target = Math.min(real, el / 1400); // never faster than a short, readable count
    shown += (target - shown) * 0.12; if (target - shown < 0.004) shown = target;
    pctEl.textContent = Math.round(shown * 100);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (shown >= 1 && !openT) {
      if (lastNow) probe.push(now - lastNow);
      if (probe.length >= 40) { setTier(); openT = now; R.classList.remove("is-loading"); R.classList.add("is-in"); setTimeout(drawMap, 500); }
    }
    lastNow = now;
    if (!openT) { scene(shown, 0, now); return; }
    // eye opens: top and bottom lids part along the lash line
    var k = clamp((now - openT) / 1150, 0, 1), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    ctx.clearRect(0, 0, cw, ch);
    var geo = { cx: cw / 2, cy: ch * 0.46, half: Math.min(cw * 0.36, 260) };
    function lidPath(top) {
      ctx.beginPath(); ctx.moveTo(-10, top ? -10 : ch + 10); ctx.lineTo(-10, geo.cy);
      ctx.lineTo(geo.cx - geo.half, geo.cy);
      for (var q = 0; q <= 40; q++) { var uq = q / 40; ctx.lineTo(geo.cx - geo.half + uq * geo.half * 2, lidY(uq, geo.cx, geo.cy, geo.half)); }
      ctx.lineTo(cw + 10, geo.cy); ctx.lineTo(cw + 10, top ? -10 : ch + 10); ctx.closePath();
    }
    ctx.save(); ctx.translate(0, -e * ch * 0.62); lidPath(true); ctx.clip(); scene(1, Math.min(1, k * 1.6), now); ctx.restore();
    ctx.save(); ctx.translate(0, e * ch * 0.62); lidPath(false); ctx.clip(); scene(1, Math.min(1, k * 1.6), now); ctx.restore();
    pctEl.parentNode.style.opacity = String(1 - k * 3);
    if (k >= 1) { finished = true; loader.classList.add("is-gone"); }
  }
  requestAnimationFrame(draw);
  // speed tier from a short frame probe after everything decoded (+ device hints)
  function setTier() {
    probe.sort(function (a, b) { return a - b; });
    var med = probe[probe.length >> 1] || 16, mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
    var save = navigator.connection && navigator.connection.saveData;
    var tier = (save || med > 45 || mem <= 2) ? "low" : (med > 24 || mem < 4 || cores <= 4) ? "mid" : "high";
    var q = new URLSearchParams(location.search).get("tier"); if (q) tier = q;
    R.setAttribute("data-tier", tier);
    W.dispatchEvent(new CustomEvent("hanced:tier", { detail: tier }));
  }
})();

})();
