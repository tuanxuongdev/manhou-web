/* Manhou website: the hero's live app demo (sections/herodemo.mjs). The two-level tool bar opens its rows like the app,
   tools and options switch, the photo follows real renders, the light / dark editor look flips, the video editor plays
   its timeline, and a short auto-tour shows it all until the visitor touches it. No tour, no playback and no sweeps
   with reduced motion; paused off screen and in a background tab. No tracking. */
(function () {
  'use strict';
  var root = document.querySelector('[data-demo]');
  if (!root) return;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hero = root.closest('.hero-visual') || document;
  var $ = function (s, el) { return (el || root).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || root).querySelectorAll(s)); };
  var toasts = {}; try { toasts = JSON.parse(root.getAttribute('data-toasts')); } catch (e) { /* keep the static toast */ }
  var toastEl = hero.querySelector('[data-toast]'), modes = hero.querySelector('.dm-modes');
  var photo = $('.dm-photo'), video = $('.dm-video'), canvas = $('.dm-canvas'), cmp = $('.dm-cmp'), range = cmp.querySelector('input');
  var edit = $('.dm-edit'), adj = $('.dm-adj'), mk = $('.dm-mk'), crop = $('.dm-crop'), ring = $('.dm-ring'), finger = $('.dm-finger');
  var edSwitch = $('[data-ed-switch]');
  /* Adjust previews: CSS filters standing in for the app's sliders (light and colour only); [value, filter]. */
  var adjusts = {}, ADJ = { exposure: [20, 'brightness(1.1)'], brightness: [25, 'brightness(1.13)'], contrast: [30, 'contrast(1.2)'], highlights: [-30, 'brightness(.94) contrast(1.06)'], shadows: [25, 'brightness(1.05) contrast(.95)'], temperature: [35, 'sepia(.22) saturate(1.12) hue-rotate(-6deg)'], tint: [15, 'hue-rotate(-4deg)'], saturation: [30, 'saturate(1.35)'] };

  /* Nothing beyond the first screen loads with the page: the small pictures (tiles, makeup base, video frames) come on
     the first tool change, the tour or a touch; a tool's full-size variants when that tool opens. */
  var hydrated = false, warmed = {};
  function hydrate() {
    if (hydrated) return; hydrated = true;
    $$('img[data-src]').forEach(function (i) { if (i.getAttribute('data-srcset')) { i.sizes = i.getAttribute('sizes') || ''; i.srcset = i.getAttribute('data-srcset'); } i.onload = function () { i.classList.add('ld'); }; i.src = i.getAttribute('data-src'); });
    $$('[data-bg]').forEach(function (b) { b.style.backgroundImage = 'url("' + b.getAttribute('data-bg') + '")'; });
  }
  function warm(sel) {
    if (warmed[sel]) return; warmed[sel] = true; hydrate();
    $$(sel).forEach(function (b) { var i = new Image(); i.sizes = $('.dm-lk').sizes; i.srcset = b.getAttribute('data-srcset') || ''; i.src = b.getAttribute('data-src'); });
  }
  var idle = function (f) { if (window.requestIdleCallback) requestIdleCallback(f, { timeout: 3000 }); else setTimeout(f, 1500); };

  /* Rows scroll the picked item into view; chip rows slide their picked pill to it (src/ui/Chip.tsx ChipRow). */
  function reveal(row, el, smooth) {
    if (!row || !el) return;
    var l = el.offsetLeft, w = el.offsetWidth, s = row.scrollLeft, vw = row.clientWidth, pad = 24;
    var to = l < s + pad ? l - pad : l + w > s + vw - pad ? l + w - vw + pad : null;
    if (to !== null) row.scrollTo({ left: Math.max(0, to), behavior: smooth && !reduce ? 'smooth' : 'auto' });
  }
  function place(row, smooth) {
    var ind = row.querySelector('.dm-ind'); if (!ind) return;
    var sel = row.querySelector('.dm-c.on, .dm-c[aria-pressed=true]');
    if (!smooth) ind.style.transition = 'none';
    if (sel) { ind.style.setProperty('--ix', sel.offsetLeft + 'px'); ind.style.setProperty('--iw', sel.offsetWidth + 'px'); }
    ind.classList.toggle('on', !!sel);
    if (!smooth) { void ind.offsetWidth; ind.style.transition = ''; }
    row.classList.add('live');
  }
  function pick(btn, attr) {
    var row = btn.closest('[data-row]') || btn.parentNode;
    $$('[' + attr + ']', row).forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
    if (row.classList.contains('dm-cr')) place(row, true);
    reveal(row, btn, true);
  }

  /* Sliders (src/ui/ValueSlider): the thumb glides, the number counts; the label is the option's name, its ↺ lit once moved. */
  function slide(sl, v, name) {
    if (!sl) return;
    var min = +sl.getAttribute('data-min'), max = +sl.getAttribute('data-max'), unit = sl.getAttribute('data-unit') || '', bi = sl.classList.contains('bi');
    var from = +sl.getAttribute('data-val') || 0, out = sl.querySelector('[data-v]'), lab = sl.querySelector('.dm-sl-l');
    sl.setAttribute('data-val', v); sl.style.setProperty('--p', ((v - min) / (max - min)) * 100);
    if (lab) lab.classList.toggle('on', !!v);
    if (name) sl.querySelector('[data-sl-name]').textContent = name;
    var fmt = function (x) { x = Math.round(x); return (bi && x > 0 ? '+' : '') + x + unit; };
    if (reduce) { out.textContent = fmt(v); return; }
    var t0 = performance.now();
    (function step(t) { var k = Math.min(1, (t - t0) / 900); k = 1 - Math.pow(1 - k, 3); out.textContent = fmt(from + (v - from) * k); if (k < 1) requestAnimationFrame(step); })(t0);
  }
  var panel = function (id) { return $('.dm-p[data-p="' + id + '"]'); };

  /* Two stacked pictures cross-fade once the new one has loaded (same as the page's look switcher). */
  function swap(holder, src, srcset) {
    var a = holder.querySelector('.sw-a'), b = holder.querySelector('.sw-b'), front = holder.classList.contains('flip') ? b : a, back = front === a ? b : a;
    if (!a.getAttribute('src')) { hydrate(); }
    back.onload = function () { back.onload = null; holder.classList.toggle('flip', back === b); };
    back.sizes = a.sizes || ''; back.srcset = srcset || ''; back.src = src;
    if (back.complete && back.naturalWidth) back.onload();
  }
  function ripple() { if (reduce) return; ring.classList.remove('go'); void ring.offsetWidth; ring.classList.add('go'); }

  /* The toast beside the phone says what the current tool does. */
  function toast(key, name, colour, iconFrom) {
    var t = toasts[key]; if (!t || !toastEl) return;
    var b = toastEl.querySelector('b'), s = toastEl.querySelector('small'), sw = toastEl.querySelector('.sw');
    toastEl.classList.add('swap');
    setTimeout(function () {
      b.textContent = t[0].replace('{name}', name || ''); s.textContent = t[1];
      sw.style.background = colour || 'linear-gradient(135deg,#F7B9D6,#F2A0C5)';
      var svg = iconFrom && iconFrom.querySelector('svg'); sw.textContent = ''; if (svg && !colour) sw.appendChild(svg.cloneNode(true));
      toastEl.classList.remove('swap');
    }, reduce ? 0 : 220);
  }

  /* Before / after split (Beauty): the divider sweeps like a thumb dragging it. */
  function setPos(p) { cmp.style.setProperty('--pos', p + '%'); range.value = String(Math.round(p)); }
  var sweepT = [];
  function sweep() {
    if (reduce) return;
    sweepT.forEach(clearTimeout); cmp.classList.add('hint');
    [[60, 22], [1150, 78], [2300, 50]].forEach(function (s) { sweepT.push(setTimeout(function () { setPos(s[1]); }, s[0])); });
    sweepT.push(setTimeout(function () { cmp.classList.remove('hint'); }, 3400));
  }
  range.addEventListener('input', function () { sweepT.forEach(clearTimeout); cmp.classList.remove('hint'); });

  /* Crop frame for a ratio (width / height; 0 = the whole photo). */
  function cropTo(r, id) {
    var W = canvas.clientWidth, H = canvas.clientHeight, w = W, h = H;
    if (id === 'free') { w = W * 0.84; h = H * 0.8; } else if (!r) { w = W * 0.94; h = H * 0.95; } else if (r) { if (W / H > r) { h = H * 0.9; w = h * r; } else { w = W * 0.9; h = w / r; } }
    var x = (W - w) / 2, y = (H - h) / 2, cs = crop.style;
    cs.setProperty('--cx', x + 'px'); cs.setProperty('--cy', y + 'px'); cs.setProperty('--cw', w / W); cs.setProperty('--ch', h / H);
    cs.setProperty('--x1', x + 1 + 'px'); cs.setProperty('--y1', y + 1 + 'px'); cs.setProperty('--x2', x + w - 1 + 'px'); cs.setProperty('--y2', y + h - 1 + 'px');
  }
  var RATIO = { free: 0, original: 0, '1:1': 1, '3:4': 3 / 4, '4:5': 4 / 5, '9:16': 9 / 16, '16:9': 16 / 9 };

  /* The bar's two levels (ui/GroupedTools): one row shows; a parent opens its row, ‹ goes back to the top row. */
  var open = root.getAttribute('data-open');
  function showRow(key) {
    if (key === open) return;
    open = key; root.setAttribute('data-open', key);
    $$('.dm-photo .dm-row').forEach(function (r) { var on = r.getAttribute('data-level') === key; if (on) r.removeAttribute('hidden'); else r.setAttribute('hidden', ''); });
  }
  var rowOf = function (id) { var b = $('.dm-photo .dm-tool[data-tool="' + id + '"]'); var r = b && b.closest('.dm-row'); return r ? r.getAttribute('data-level') : 'top'; };
  function lightParents(id) {
    var key = rowOf(id);
    $$('.dm-row[data-level=top] .dm-tool.par').forEach(function (p) { p.classList.toggle('lit', p.getAttribute('data-open') === key); });
  }

  /* Tools. */
  var tool = root.getAttribute('data-tool');
  var cur = { beauty: 'smooth', adjust: 'brightness', makeup: 'lipstick' };
  function setTool(id) {
    if (id === tool) return;
    tool = id; root.setAttribute('data-tool', id); hydrate();
    if (id === 'filters') warm('.dm-tile'); else if (id === 'makeup') warm('.dm-swb');
    var btn = null;
    $$('.dm-photo .dm-tool[data-tool]').forEach(function (b) { var on = b.getAttribute('data-tool') === id; b.setAttribute('aria-pressed', String(on)); if (on) btn = b; });
    lightParents(id); showRow(rowOf(id));
    var p = panel(id);
    $$('.dm-cr[data-row]', p).forEach(function (r) { place(r, false); });
    if (id === 'beauty') { setPos(50); sweep(); toast('beauty', '', '', btn); }
    else if (id === 'filters') { var t = $('.dm-tile[aria-pressed=true]'); toast('filters', t ? t.getAttribute('data-name') : '', t ? t.style.getPropertyValue('--strip') : '', btn); }
    else if (id === 'crop') { var c = $('[data-ratio][aria-pressed=true]'); cropTo(c ? RATIO[c.getAttribute('data-ratio')] : 0, c ? c.getAttribute('data-ratio') : 'original'); toast('crop', '', '', btn); }
    else if (id === 'makeup') { var l = $('.dm-swb[aria-pressed=true]'); if (l) toast('makeup', l.getAttribute('data-name'), l.style.getPropertyValue('--c')); else pickLip($('.dm-swb[data-lip="2"]')); }
    else toast(id, '', '', btn);
  }
  function pickLook(btn) {
    warm('.dm-tile'); pick(btn, 'data-look');
    var name = btn.getAttribute('data-name'), int = +btn.getAttribute('data-int');
    swap(edit, btn.getAttribute('data-src'), btn.getAttribute('data-srcset'));
    if (adj.getAttribute('src')) { adj.srcset = btn.getAttribute('data-srcset'); adj.src = btn.getAttribute('data-src'); }
    root.querySelector('[data-lkn]').textContent = name;
    root.querySelector('.dm-lkb').lastChild.textContent = ' · ' + int;
    slide($('.dm-sl', panel('filters')), int);
    toast('filters', name, btn.style.getPropertyValue('--strip')); ripple();
  }
  /* An option (Beauty, Adjust, Makeup rows): picked in the accent; its slider shows its name and value; a set one keeps a dot. */
  var VALUE = { beauty: { smooth: 45, auto: 60, whiten: 30, blemish: 70, darkCircles: 40, eyeBags: 35, teeth: 40 }, makeup: { lipstick: 60 } };
  function pickOption(btn) {
    var row = btn.closest('.dm-or'), p = row.getAttribute('data-for'), id = btn.getAttribute('data-opt'), name = btn.getAttribute('data-name');
    pick(btn, 'data-opt'); cur[p] = id;
    var v = btn.classList.contains('set') ? +(btn.getAttribute('data-v') || (VALUE[p] && VALUE[p][id]) || 30) : 0;
    if (p === 'adjust' && ADJ[id]) {
      var a = ADJ[id]; adjusts[id] = a[1]; v = a[0];
      if (!adj.getAttribute('src')) { var f = edit.classList.contains('flip') ? edit.querySelector('.sw-b') : edit.querySelector('.sw-a'); adj.sizes = f.sizes; adj.srcset = f.srcset; adj.src = f.currentSrc || f.src; }
      adj.style.filter = Object.keys(adjusts).map(function (k) { return adjusts[k]; }).join(' ');
      adj.style.opacity = '1';
    } else if (p === 'beauty' && !btn.classList.contains('set')) { v = (VALUE.beauty[id] || 30); ripple(); }
    if (v) { btn.classList.add('set'); btn.setAttribute('data-v', v); }
    var sl = $('.dm-sl', panel(p));
    sl.querySelector('[data-sl-name]').textContent = name;
    slide(sl, v, name);
  }
  function pickRatio(btn) { pick(btn, 'data-ratio'); var id = btn.getAttribute('data-ratio'); cropTo(RATIO[id], id); }
  function pickLip(btn) {
    warm('.dm-swb'); $$('.dm-swb').forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
    swap(mk, btn.getAttribute('data-src'), btn.getAttribute('data-srcset'));
    var lip = $('.dm-o[data-opt=lipstick]'); if (lip) { lip.classList.add('set'); }
    slide($('.dm-sl', panel('makeup')), 60);
    toast('makeup', btn.getAttribute('data-name'), btn.style.getPropertyValue('--c'));
  }
  /* The light / dark editor (the sun / moon button over the photo editor, src/ui/EditorLookSwitch). */
  function flipLook(to) {
    var light = to === undefined ? root.getAttribute('data-ed') !== 'light' : to;
    root.setAttribute('data-ed', light ? 'light' : 'dark');
    edSwitch.setAttribute('aria-pressed', String(light));
    edSwitch.setAttribute('aria-label', edSwitch.getAttribute(light ? 'data-dark' : 'data-light'));
  }

  /* Ảnh | Video. */
  var mode = 'photo', modeInd = modes && modes.querySelector('.dm-modes-ind');
  function placeMode(smooth) {
    if (!modes) return;
    var on = modes.querySelector('[aria-pressed=true]');
    if (!smooth) modeInd.style.transition = 'none';
    modeInd.style.setProperty('--ix', on.offsetLeft + 'px'); modeInd.style.setProperty('--iw', on.offsetWidth + 'px');
    if (!smooth) { void modeInd.offsetWidth; modeInd.style.transition = ''; }
  }
  function setMode(m) {
    if (m === mode) return;
    mode = m; root.setAttribute('data-mode', m); hydrate();
    if (modes) { $$('[data-mode]', modes).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === m)); }); placeMode(true); }
    var v = m === 'video';
    [[photo, v], [video, !v]].forEach(function (x) { x[0].setAttribute('aria-hidden', String(x[1])); if (x[1]) x[0].setAttribute('inert', ''); else x[0].removeAttribute('inert'); });
    if (v) { toast('video', '', '', modes && modes.querySelector('[data-mode=video]')); play(); } else { stopVideo(); toast(tool, tool === 'filters' ? $('.dm-tile[aria-pressed=true]').getAttribute('data-name') : '', '', $('.dm-tool[aria-pressed=true]')); }
  }

  /* Video editor: the playhead runs along the timeline, the preview follows the clip under it. */
  var total = +root.getAttribute('data-total'), clips = $$('.dm-clip'), frames = $$('.dm-vf'), head = $('.dm-head'), tc = $('[data-tc]'), badge = $('[data-badge]');
  var vt = 0, last = 0, raf = 0, cl = -1, sec = -1;
  var mmss = function (s) { s = Math.floor(s); return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60); };
  function renderVideo() {
    head.style.transform = 'translateX(' + (vt / total) * 100 + '%)';
    var i = 0; while (i < clips.length - 1 && vt >= +clips[i + 1].getAttribute('data-at')) i++;
    if (i !== cl) {
      if (cl >= 0) { frames[cl].classList.remove('on'); clips[cl].classList.remove('on'); }
      cl = i; var f = frames[i]; f.classList.remove('kb'); void f.offsetWidth; if (!reduce) f.classList.add('kb'); f.classList.add('on'); clips[i].classList.add('on');
      badge.textContent = clips[i].getAttribute('aria-label');
    }
    var s = Math.floor(vt); if (s !== sec) { sec = s; tc.textContent = mmss(vt) + ' / ' + mmss(total); }
  }
  function frame(ts) { if (last) vt = (vt + (ts - last) / 1000) % total; last = ts; renderVideo(); raf = requestAnimationFrame(frame); }
  function play() { if (reduce || raf || mode !== 'video' || !shown || document.hidden) { renderVideo(); return; } last = 0; raf = requestAnimationFrame(frame); }
  function stopVideo() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  clips.forEach(function (c) { c.addEventListener('click', function () { vt = +c.getAttribute('data-at') + 0.01; renderVideo(); }); });
  renderVideo();

  /* Taps. */
  root.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !root.contains(b)) return;
    if (b.hasAttribute('data-tool')) setTool(b.getAttribute('data-tool'));
    else if (b.hasAttribute('data-open')) showRow(b.getAttribute('data-open'));
    else if (b.hasAttribute('data-opt')) pickOption(b);
    else if (b.hasAttribute('data-look')) pickLook(b);
    else if (b.hasAttribute('data-ratio')) pickRatio(b);
    else if (b.hasAttribute('data-lip')) pickLip(b);
    else if (b.hasAttribute('data-ed-switch')) flipLook();
  });
  if (modes) { modes.addEventListener('click', function (e) { var b = e.target.closest('[data-mode]'); if (b) setMode(b.getAttribute('data-mode')); }); }
  addEventListener('resize', function () { $$('.dm-cr.live').forEach(function (r) { place(r, false); }); placeMode(false); if (tool === 'crop') { var c = $('[data-ratio][aria-pressed=true]'); cropTo(c ? RATIO[c.getAttribute('data-ratio')] : 0, c ? c.getAttribute('data-ratio') : 'original'); } });

  /* Auto-tour: while on screen and untouched, a finger walks through the bar's rows and tools (~3.5 s each), flips the
     editor light and back, and visits the video editor. Any touch, click, key or focus inside stops it for good. */
  var shown = false, touched = false, stopped = reduce, timer = 0, rem = 4200, qi = 0, round = 0;
  function local(el) {
    var x = el.offsetWidth / 2, y = el.offsetHeight / 2, n = el;
    while (n && n !== root) {
      x += n.offsetLeft; y += n.offsetTop;
      var p = n.offsetParent;
      for (var a = n.parentNode; a && a !== p && a !== root; a = a.parentNode) { x -= a.scrollLeft || 0; y -= a.scrollTop || 0; }
      if (p && p !== root) { x -= p.scrollLeft || 0; y -= p.scrollTop || 0; }
      n = p;
    }
    return [x, y];
  }
  function point(el) { var xy = local(el); finger.style.setProperty('--fx', xy[0] + 'px'); finger.style.setProperty('--fy', xy[1] + 'px'); finger.classList.add('on'); }
  function press(el, act) { finger.classList.remove('tap'); void finger.offsetWidth; finger.classList.add('tap'); el.classList.add('pressed'); setTimeout(function () { el.classList.remove('pressed'); }, 160); act(el); }
  /** A tap: the finger glides to the target (650 ms), presses, then the screen has `after` ms. A missing target is skipped. */
  function tap(get, act, after) { var el; return [function () { el = get(); if (el) point(el); return el ? 650 : 0; }, function () { if (el) press(el, act); return el ? after : 0; }]; }
  /** Go to a tool the way a person would: ‹ back to the top row if needed, the category, then the tool. */
  function go(id, after) {
    return [].concat(
      tap(function () { var k = rowOf(id); return open !== 'top' && open !== k ? $('.dm-row[data-level="' + open + '"] .dm-back') : null; }, function () { showRow('top'); }, 450),
      tap(function () { var k = rowOf(id); return open !== k && k !== 'top' ? $('.dm-row[data-level=top] [data-open="' + k + '"]') : null; }, function (el) { showRow(el.getAttribute('data-open')); }, 500),
      tap(function () { return $('.dm-photo .dm-tool[data-tool="' + id + '"]'); }, function () { setTool(id); }, after));
  }
  var opt = function (id) { return function () { return $('.dm-o[data-opt="' + id + '"]'); }; };
  var LOOKS = ['golden-hour', 'peach-milk', 'mint-air'];
  var steps = [].concat(
    go('filters', 700),
    tap(function () { return $('[data-look="' + LOOKS[round % LOOKS.length] + '"]'); }, pickLook, 1900),
    go('adjust', 600),
    tap(opt('brightness'), pickOption, 1300),
    tap(opt('temperature'), pickOption, 1400),
    tap(function () { return edSwitch; }, function () { flipLook(true); }, 1500),
    go('crop', 600),
    tap(function () { return $('[data-ratio="4:5"]'); }, pickRatio, 1200),
    tap(function () { return $('[data-ratio="1:1"]'); }, pickRatio, 1300),
    tap(function () { return edSwitch; }, function () { flipLook(false); }, 900),
    go('makeup', 700),
    tap(function () { return $('[data-lip="' + (round % 2 ? 2 : 3) + '"]'); }, pickLip, 1500),
    tap(function () { return $('[data-lip="' + (round % 2 ? 4 : 1) + '"]'); }, pickLip, 1500),
    [function () { finger.classList.remove('on'); setMode('video'); return 6500; }, function () { setMode('photo'); return 300; }],
    go('beauty', 900),
    tap(opt('whiten'), pickOption, 2200),
    [function () { round++; finger.classList.remove('on'); resetEdits(); return 400; }]
  );
  function resetEdits() {
    adjusts = {}; adj.style.opacity = '0'; flipLook(false);
    $$('.dm-or[data-for=adjust] .dm-o').forEach(function (b) { b.classList.remove('set'); b.removeAttribute('data-v'); });
    $$('.dm-or[data-for=beauty] .dm-o').forEach(function (b) { if (b.getAttribute('data-opt') !== 'smooth') { b.classList.remove('set'); b.removeAttribute('data-v'); } });
    $$('[data-ratio]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-ratio') === 'original')); });
    $$('.dm-cr.live').forEach(function (r) { place(r, false); });
    [['adjust', 'brightness', 0], ['beauty', 'smooth', 45]].forEach(function (x) {
      var b = $('.dm-or[data-for=' + x[0] + '] [data-opt=' + x[1] + ']'), sl = $('.dm-sl', panel(x[0]));
      pick(b, 'data-opt'); cur[x[0]] = x[1]; slide(sl, x[2], b.getAttribute('data-name'));
    });
  }
  function active() { return shown && !stopped && !document.hidden; }
  function tick() {
    if (!active()) return;
    rem -= 100; if (rem > 0) return;
    var s = steps[qi]; qi = (qi + 1) % steps.length; rem = s() || 0;
  }
  function stopTour() { touched = true; if (stopped) return; stopped = true; clearInterval(timer); finger.classList.remove('on'); hydrate(); }
  if (!reduce) {
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) { root.addEventListener(ev, stopTour, { passive: true }); if (modes) modes.addEventListener(ev, stopTour, { passive: true }); });
    root.addEventListener('focusin', function (e) { if (e.target.matches(':focus-visible')) stopTour(); });
    if (modes) modes.addEventListener('focusin', stopTour);
    timer = setInterval(tick, 100);
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) {
      shown = en[0].isIntersecting;
      if (shown && mode === 'video') play(); else if (!shown) stopVideo();
    }, { threshold: 0.35 }).observe(root);
  } else shown = true;
  document.addEventListener('visibilitychange', function () { if (document.hidden) stopVideo(); else if (mode === 'video') play(); });
  /* After load, when the browser is idle: place the sliding pills (they read layout), then sweep once if on screen. */
  function ready() { idle(function () { $$('.dm-cr[data-row]').forEach(function (r) { place(r, false); }); if (modes) { placeMode(false); modes.classList.add('live'); } setTimeout(function () { if (shown && tool === 'beauty' && !touched) sweep(); }, 600); }); }
  if (document.readyState === 'complete') ready(); else addEventListener('load', ready);
})();
