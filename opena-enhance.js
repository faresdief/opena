/*
 * Opena enhancement layer.
 *
 * Added on top of the built app, without touching its bundle:
 *   1. a plastic press on every control: it dips toward the finger, its shadow
 *      collapses, and it springs back on release;
 *   2. an ink layer over the open document: pen, ballpoint, pencil, highlighter,
 *      bold marker and eraser, plus a straight-edge line, a protractor and a
 *      compass, all behind one floating pen control with colour, undo and clear.
 *
 * Loaded with a <script> tag on the served site, or injected by the Android
 * shell after the page loads. Nothing here is required for the app to work; if
 * it fails the app behaves exactly as it did before.
 */
(function () {
  'use strict';

  if (window.__openaEnhance) return;
  window.__openaEnhance = true;

  var d = document;

  function injectStyle(id, css) {
    if (d.getElementById(id)) return;
    var s = d.createElement('style');
    s.id = id;
    s.textContent = css;
    (d.head || d.documentElement).appendChild(s);
  }

  function toast(msg) {
    var t = d.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('on'); }, 1800);
  }

  /* ================================================================== */
  /* 1. plastic press                                                   */
  /* ================================================================== */

  injectStyle('op-press-css', [
    'button,.row,.sr,.nav,#hlbtn{',
    '-webkit-tap-highlight-color:transparent;',
    'transition:transform .17s cubic-bezier(.22,.9,.32,1.35),box-shadow .17s ease,',
    'background-color .17s ease,filter .17s ease;',
    'transform:translateY(0) scale(1);}',
    'button:active,.row:active,.sr:active,.nav:active,#hlbtn:active,',
    'button.op-press,.row.op-press,.sr.op-press,.nav.op-press,#hlbtn.op-press{',
    'transform:translateY(1.6px) scale(.962)!important;',
    'box-shadow:inset 0 2px 5px rgba(0,0,0,.18),inset 0 -1px 0 rgba(255,255,255,.22)!important;',
    'filter:brightness(.965);}'
  ].join(''));

  var PRESSABLE = 'button,.row,.sr,.nav,#hlbtn';

  function pressable(node) {
    while (node && node !== d) {
      if (node.nodeType === 1 && node.matches && node.matches(PRESSABLE)) return node;
      node = node.parentNode;
    }
    return null;
  }

  var pressed = null;

  d.addEventListener('pointerdown', function (e) {
    var el = pressable(e.target);
    if (!el) return;
    pressed = el;
    el.classList.add('op-press');
  }, true);

  function releasePress() {
    if (!pressed) return;
    var el = pressed;
    pressed = null;
    setTimeout(function () { el.classList.remove('op-press'); }, 90);
  }

  d.addEventListener('pointerup', releasePress, true);
  d.addEventListener('pointercancel', releasePress, true);

  /* ================================================================== */
  /* 2. ink                                                             */
  /* ================================================================== */

  var INK_COLORS = ['#2b2a27', '#2f5bd7', '#d93a3a', '#2e8b57', '#e08a1e', '#7a4fd0'];
  var HL_COLORS = ['#ffe27a', '#a8e6a3', '#ffb3d1', '#a9d8ff', '#ffd0a0'];

  // widths are a fraction of the document width, so ink scales with zoom
  var PENS = {
    pen: { label: 'Pen', width: 0.0082, alpha: 1, cap: 'round', blend: 'source-over' },
    ballpoint: { label: 'Ballpoint', width: 0.0052, alpha: 0.92, cap: 'round', blend: 'source-over' },
    pencil: { label: 'Pencil', width: 0.0062, alpha: 0.42, cap: 'round', blend: 'source-over' },
    highlighter: { label: 'Highlighter', width: 0.052, alpha: 0.34, cap: 'butt', blend: 'multiply' },
    bold: { label: 'Bold', width: 0.019, alpha: 1, cap: 'round', blend: 'source-over' },
    eraser: { label: 'Eraser', width: 0.03, alpha: 1, cap: 'round', blend: 'source-over' }
  };

  var state = {
    active: false,
    pen: 'pen',
    color: INK_COLORS[0],
    hlColor: HL_COLORS[0],
    line: false,
    compass: false,
    protractor: false,
    strokes: [],
    undo: [],
    key: null,
    drawing: null,
    erasing: null,
    pan: null
  };

  var view = d.getElementById('view');
  if (!view) return;

  var canvas = d.createElement('canvas');
  canvas.id = 'op-ink';
  canvas.style.cssText = 'position:fixed;left:0;top:0;z-index:2;';
  d.body.appendChild(canvas);
  var ctx = canvas.getContext('2d');

  var dry = d.createElement('canvas');
  var dctx = dry.getContext('2d');
  var dryDirty = true;

  injectStyle('op-ink-css', [
    'body.op-drawing #view{user-select:none;-webkit-user-select:none;}',
    '#op-ink{pointer-events:none;}',
    'body.op-drawing #op-ink{pointer-events:auto;touch-action:none;cursor:crosshair;}',

    /* ---- bottom dock ---- */
    '#op-dock{position:fixed;left:0;right:0;bottom:0;z-index:16;display:none;',
    'background:var(--card);border-top:1px solid var(--line);',
    'padding:4px 6px calc(4px + env(safe-area-inset-bottom));box-shadow:0 -2px 10px rgba(0,0,0,.10);}',
    '#op-dock.on{display:block;}',
    '#op-dock.drawing{border-top:2px solid var(--acc);padding-top:3px;}',
    '.op-drow{display:flex;align-items:center;gap:3px;}',
    '.op-drow2{display:none;margin-top:4px;}',
    '#op-dock.drawing .op-drow2{display:flex;}',
    '#op-toggle{position:relative;width:44px;height:38px;border-radius:11px;border:1px solid var(--line);',
    'background:var(--bg);color:var(--ink);display:grid;place-items:center;flex:none;padding:0;}',
    '#op-toggle svg{width:19px;height:19px;}',
    '#op-dock.drawing #op-toggle{background:var(--acc);border-color:var(--acc);color:var(--bg);}',
    '#op-toggle .op-dot{position:absolute;right:3px;bottom:3px;width:9px;height:9px;border-radius:50%;',
    'border:1px solid var(--card);background:var(--c);}',
    '.op-pen{flex:1;min-width:0;height:38px;border:1px solid transparent;border-radius:10px;',
    'background:none;color:var(--ink);display:grid;place-items:center;padding:0;}',
    '.op-pen svg{width:19px;height:19px;}',
    '.op-pen.on{background:var(--acc2);border-color:var(--acc);color:var(--acc);}',
    '.op-mini{width:36px;height:38px;border-radius:10px;border:1px solid var(--line);background:var(--bg);',
    'color:var(--ink);display:grid;place-items:center;flex:none;padding:0;}',
    '.op-mini svg{width:17px;height:17px;}',
    '.op-mini:disabled{opacity:.35;}',
    '.op-colors{display:flex;align-items:center;gap:5px;flex:1;}',
    '.op-sw{width:26px;height:26px;border-radius:50%;border:2px solid var(--line);background:var(--c);',
    'padding:0;flex:none;}',
    '.op-sw.on{border-color:var(--acc);box-shadow:0 0 0 2px var(--acc2);}',
    '.op-guide{width:40px;height:32px;border-radius:9px;border:1px solid var(--line);background:var(--bg);',
    'color:var(--ink);display:grid;place-items:center;flex:none;padding:0;}',
    '.op-guide svg{width:17px;height:17px;}',
    '.op-guide.on{background:var(--acc2);border-color:var(--acc);color:var(--acc);}',
    '.op-sep{width:1px;height:22px;background:var(--line);margin:0 2px;flex:none;}',
    '#op-done{height:32px;padding:0 11px;border-radius:9px;border:1px solid var(--acc);background:var(--acc);',
    'color:var(--bg);font:inherit;font-size:12px;font-weight:600;flex:none;}',
    'body.op-hasdock #view{padding-bottom:calc(var(--op-dock-h,52px) + 6px);}',
    'body.op-hasdock #toast{bottom:calc(var(--op-dock-h,52px) + 18px);}',

    /* ---- protractor ---- */
    '#op-protractor{position:fixed;z-index:3;pointer-events:none;display:none;',
    'transform-origin:50% 100%;will-change:transform;}',
    '#op-protractor.on{display:block;}',
    '#op-protractor .op-grip{position:absolute;pointer-events:auto;touch-action:none;}',
    '#op-pgrip{left:calc(50% - 19px);bottom:-19px;width:38px;height:38px;border-radius:50%;',
    'background:var(--card);border:1px solid var(--acc);color:var(--acc);display:grid;',
    'place-items:center;font-size:15px;box-shadow:0 2px 8px rgba(0,0,0,.2);}',
    '#op-prot{right:-16px;top:calc(50% - 16px);width:32px;height:32px;border-radius:50%;',
    'background:var(--acc);color:var(--bg);display:grid;place-items:center;font-size:9px;',
    'box-shadow:0 2px 8px rgba(0,0,0,.25);}',
    '#op-pclose{left:calc(50% - 60px);bottom:-19px;width:34px;height:34px;border-radius:50%;',
    'background:var(--card);border:1px solid var(--line);color:var(--mute);display:grid;',
    'place-items:center;font-size:16px;box-shadow:0 2px 8px rgba(0,0,0,.16);}'
  ].join(''));

  var ICONS = {
    pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1 10-10-3-3L5 16z"/><path d="M14 6l3 3"/></svg>',
    ballpoint: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l5 5-9 9H4v-4z"/><path d="M4 21h6"/></svg>',
    pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19l3-.6L20 6.4 17.6 4 5.6 16z"/><path d="M15.6 6.4l2.4 2.4"/><path d="M5 19l1-3"/></svg>',
    highlighter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 15l-4 4h6l4-4"/><path d="M9 15l6-9 4 3-6 9z"/></svg>',
    bold: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19l3-.7L19 7.3 16.7 5 5.7 16z"/></svg>',
    eraser: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 20h11"/><path d="M4.5 15.5l7-7 6 6-4.5 4.5H8z"/></svg>',
    line: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 19L20 5"/><circle cx="4" cy="19" r="1.6" fill="currentColor"/><circle cx="20" cy="5" r="1.6" fill="currentColor"/></svg>',
    protractor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 17a9 9 0 0118 0z"/><path d="M12 17V8"/></svg>',
    compass: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 20.5l3-16 3 16"/><path d="M7.8 17h8.4"/><circle cx="12" cy="3.6" r="1.5" fill="currentColor"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h9a7 7 0 010 14H7"/></svg>',
    clear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6 7l1 13h10l1-13"/></svg>'
  };

  /* the dock: one compact strip pinned to the very bottom edge */
  var dock = d.createElement('div');
  dock.id = 'op-dock';
  dock.setAttribute('role', 'toolbar');
  dock.setAttribute('aria-label', 'Drawing tools');

  var row1 = d.createElement('div');
  row1.className = 'op-drow';
  var row2 = d.createElement('div');
  row2.className = 'op-drow op-drow2';

  var toggle = d.createElement('button');
  toggle.id = 'op-toggle';
  toggle.type = 'button';
  toggle.setAttribute('aria-label', 'Draw on the document');

  var pensWrap = d.createElement('div');
  pensWrap.style.cssText = 'display:flex;align-items:center;gap:2px;flex:1;min-width:0;';

  var undoBtn = d.createElement('button');
  undoBtn.type = 'button';
  undoBtn.id = 'op-undo';
  undoBtn.className = 'op-mini';
  undoBtn.setAttribute('aria-label', 'Undo');
  undoBtn.setAttribute('title', 'Undo');
  undoBtn.innerHTML = ICONS.undo;
  undoBtn.addEventListener('click', undo);

  var clearBtn = d.createElement('button');
  clearBtn.type = 'button';
  clearBtn.id = 'op-clear';
  clearBtn.className = 'op-mini';
  clearBtn.setAttribute('aria-label', 'Clear this page');
  clearBtn.setAttribute('title', 'Clear this page');
  clearBtn.innerHTML = ICONS.clear;
  clearBtn.addEventListener('click', clearAll);

  var colorWrap = d.createElement('div');
  colorWrap.className = 'op-colors';

  var sep = d.createElement('span');
  sep.className = 'op-sep';

  var doneBtn = d.createElement('button');
  doneBtn.id = 'op-done';
  doneBtn.type = 'button';
  doneBtn.textContent = 'Done';
  doneBtn.addEventListener('click', function () { setActive(false); });

  row1.appendChild(toggle);
  row1.appendChild(pensWrap);
  row1.appendChild(undoBtn);
  row1.appendChild(clearBtn);
  row2.appendChild(colorWrap);
  row2.appendChild(sep);
  dock.appendChild(row1);
  dock.appendChild(row2);
  d.body.appendChild(dock);

  var penButtons = {};
  ['pen', 'ballpoint', 'pencil', 'highlighter', 'bold', 'eraser'].forEach(function (name) {
    var b = d.createElement('button');
    b.type = 'button';
    b.className = 'op-pen';
    b.setAttribute('data-pen', name);
    b.setAttribute('aria-label', PENS[name].label);
    b.setAttribute('title', PENS[name].label);
    b.innerHTML = ICONS[name];
    b.addEventListener('click', function () { selectPen(name); });
    pensWrap.appendChild(b);
    penButtons[name] = b;
  });

  var swatches = [];

  function buildSwatches() {
    colorWrap.innerHTML = '';
    swatches = [];
    var list = state.pen === 'highlighter' ? HL_COLORS : INK_COLORS;
    var current = activeColor();
    list.forEach(function (c) {
      var b = d.createElement('button');
      b.type = 'button';
      b.className = 'op-sw';
      b.style.setProperty('--c', c);
      b.setAttribute('data-color', c);
      b.setAttribute('aria-label', 'Colour ' + c);
      if (c === current) b.classList.add('on');
      b.addEventListener('click', function () { selectColor(c); });
      colorWrap.appendChild(b);
      swatches.push(b);
    });
  }

  function selectColor(c) {
    if (state.pen === 'highlighter') state.hlColor = c; else state.color = c;
    swatches.forEach(function (s) {
      s.classList.toggle('on', s.getAttribute('data-color') === c);
    });
    updateToggle();
  }

  function activeColor() {
    return state.pen === 'highlighter' ? state.hlColor : state.color;
  }

  function updateToggle() {
    toggle.innerHTML = ICONS[state.pen] + '<span class="op-dot"></span>';
    var dot = toggle.querySelector('.op-dot');
    if (dot) dot.style.setProperty('--c', activeColor());
  }

  function selectPen(name) {
    state.pen = name;
    if (name === 'eraser') {
      state.line = false;
      state.compass = false;
    }
    Object.keys(penButtons).forEach(function (k) {
      penButtons[k].classList.toggle('on', k === name);
    });
    colorWrap.style.display = name === 'eraser' ? 'none' : 'flex';
    buildSwatches();
    syncGuideButtons();
    updateToggle();
    if (!state.active) setActive(true);
  }

  var guideButtons = {};

  function makeGuideButton(name, label) {
    var b = d.createElement('button');
    b.type = 'button';
    b.className = 'op-guide';
    b.setAttribute('data-guide', name);
    b.setAttribute('aria-label', label);
    b.setAttribute('title', label);
    b.innerHTML = ICONS[name];
    b.addEventListener('click', function () {
      if (name === 'line') {
        state.line = !state.line;
        if (state.line) state.compass = false;
      } else if (name === 'compass') {
        state.compass = !state.compass;
        if (state.compass) state.line = false;
      } else {
        state.protractor = !state.protractor;
        showProtractor(state.protractor);
      }
      if (state.pen === 'eraser' && name !== 'protractor') selectPen('pen');
      syncGuideButtons();
      if (!state.active) setActive(true);
    });
    row2.appendChild(b);
    guideButtons[name] = b;
    return b;
  }

  makeGuideButton('line', 'Straight line');
  makeGuideButton('protractor', 'Protractor');
  makeGuideButton('compass', 'Compass');
  row2.appendChild(doneBtn);

  function syncGuideButtons() {
    guideButtons.line.classList.toggle('on', state.line);
    guideButtons.compass.classList.toggle('on', state.compass);
    guideButtons.protractor.classList.toggle('on', state.protractor);
  }

  function measureDock() {
    var h = dock.getBoundingClientRect().height;
    if (h) d.documentElement.style.setProperty('--op-dock-h', Math.round(h) + 'px');
  }

  function setActive(on) {
    state.active = on;
    d.body.classList.toggle('op-drawing', on);
    dock.classList.toggle('drawing', on);
    if (!on) {
      state.drawing = null;
      state.erasing = null;
      state.pan = null;
    }
    measureDock();
    paint();
  }

  toggle.addEventListener('click', function () {
    setActive(!state.active);
  });

  selectPen(state.pen);
  updateToggle();

  /* ---------------- protractor ---------------- */

  var prot = d.createElement('div');
  prot.id = 'op-protractor';
  var PW = 320, PH = 172, PR = 150, PCX = PW / 2, PCY = PH - 12;

  (function buildProtractor() {
    var svgNS = 'http://www.w3.org/2000/svg';
    var svg = d.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', PW);
    svg.setAttribute('height', PH);
    svg.setAttribute('viewBox', '0 0 ' + PW + ' ' + PH);
    svg.style.display = 'block';
    svg.style.overflow = 'visible';

    var body = d.createElementNS(svgNS, 'path');
    body.setAttribute('d', 'M' + (PCX - PR) + ' ' + PCY + ' A' + PR + ' ' + PR + ' 0 0 1 ' + (PCX + PR) + ' ' + PCY + ' Z');
    body.setAttribute('fill', 'rgba(120,150,190,.10)');
    body.setAttribute('stroke', 'rgba(60,90,130,.75)');
    body.setAttribute('stroke-width', '1.4');
    svg.appendChild(body);

    var inner = d.createElementNS(svgNS, 'path');
    inner.setAttribute('d', 'M' + (PCX - PR + 34) + ' ' + PCY + ' A' + (PR - 34) + ' ' + (PR - 34) + ' 0 0 1 ' + (PCX + PR - 34) + ' ' + PCY);
    inner.setAttribute('fill', 'none');
    inner.setAttribute('stroke', 'rgba(60,90,130,.35)');
    inner.setAttribute('stroke-width', '1');
    svg.appendChild(inner);

    for (var a = 0; a <= 180; a += 5) {
      var rad = (a * Math.PI) / 180;
      var major = a % 10 === 0;
      var len = major ? 13 : 7;
      var r1 = PR - 1;
      var r2 = PR - 1 - len;
      var x1 = PCX + Math.cos(Math.PI - rad) * r1;
      var y1 = PCY - Math.sin(Math.PI - rad) * r1;
      var x2 = PCX + Math.cos(Math.PI - rad) * r2;
      var y2 = PCY - Math.sin(Math.PI - rad) * r2;
      var tick = d.createElementNS(svgNS, 'line');
      tick.setAttribute('x1', x1.toFixed(1));
      tick.setAttribute('y1', y1.toFixed(1));
      tick.setAttribute('x2', x2.toFixed(1));
      tick.setAttribute('y2', y2.toFixed(1));
      tick.setAttribute('stroke', 'rgba(40,70,110,.85)');
      tick.setAttribute('stroke-width', major ? '1.3' : '0.9');
      svg.appendChild(tick);

      if (a % 30 === 0) {
        var lx = PCX + Math.cos(Math.PI - rad) * (PR - 30);
        var ly = PCY - Math.sin(Math.PI - rad) * (PR - 30);
        var label = d.createElementNS(svgNS, 'text');
        label.setAttribute('x', lx.toFixed(1));
        label.setAttribute('y', ly.toFixed(1));
        label.setAttribute('text-anchor', 'middle');
        label.setAttribute('dominant-baseline', 'middle');
        label.setAttribute('font-size', '12');
        label.setAttribute('font-family', 'system-ui,sans-serif');
        label.setAttribute('fill', 'rgba(30,55,90,.95)');
        label.textContent = String(a);
        svg.appendChild(label);
      }
    }

    var center = d.createElementNS(svgNS, 'circle');
    center.setAttribute('cx', PCX);
    center.setAttribute('cy', PCY);
    center.setAttribute('r', '2.6');
    center.setAttribute('fill', 'rgba(30,55,90,.9)');
    svg.appendChild(center);

    prot.appendChild(svg);
  })();

  var grip = d.createElement('div');
  grip.id = 'op-pgrip';
  grip.className = 'op-grip';
  grip.setAttribute('aria-label', 'Move protractor');
  grip.innerHTML = '✥';
  prot.appendChild(grip);

  var closeBtn = d.createElement('div');
  closeBtn.id = 'op-pclose';
  closeBtn.className = 'op-grip';
  closeBtn.setAttribute('role', 'button');
  closeBtn.setAttribute('aria-label', 'Close protractor');
  closeBtn.innerHTML = '✕';
  closeBtn.addEventListener('pointerdown', function (e) {
    e.stopPropagation();
    state.protractor = false;
    showProtractor(false);
    syncGuideButtons();
  });
  prot.appendChild(closeBtn);

  var knob = d.createElement('div');
  knob.id = 'op-prot';
  knob.className = 'op-grip';
  knob.setAttribute('aria-label', 'Rotate protractor');
  knob.textContent = '0°';
  prot.appendChild(knob);

  d.body.appendChild(prot);

  var protState = { x: 40, y: 0, rot: 0, placed: false };

  function showProtractor(on) {
    prot.classList.toggle('on', on);
    if (on && !protState.placed) {
      protState.x = Math.max(8, (window.innerWidth - PW) / 2);
      var dh = dock.getBoundingClientRect().height || 0;
      protState.y = Math.min(Math.round(window.innerHeight * 0.42),
        Math.max(8, window.innerHeight - PH - dh - 24));
      protState.placed = true;
    }
    placeProtractor();
  }

  function placeProtractor() {
    prot.style.left = protState.x + 'px';
    prot.style.top = protState.y + 'px';
    prot.style.width = PW + 'px';
    prot.style.height = PH + 'px';
    prot.style.transform = 'rotate(' + protState.rot + 'deg)';
    knob.textContent = Math.round(((protState.rot % 360) + 360) % 360) + '°';
  }

  function dragProtractor(el, onMove) {
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      var startX = e.clientX, startY = e.clientY;
      var baseX = protState.x, baseY = protState.y;
      var rect = prot.getBoundingClientRect();
      var cx = rect.left + PW / 2, cy = rect.top + PH - 12;
      var baseRot = protState.rot;
      var baseAngle = Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI;

      function move(ev) {
        if (onMove === 'rotate') {
          var a = Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI;
          protState.rot = baseRot + (a - baseAngle);
        } else {
          protState.x = baseX + (ev.clientX - startX);
          protState.y = baseY + (ev.clientY - startY);
        }
        placeProtractor();
      }
      function up() {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
      }
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    });
  }

  dragProtractor(grip, 'move');
  dragProtractor(knob, 'rotate');

  /* ---------------- geometry ---------------- */

  function surface() {
    var v = d.getElementById('view');
    if (!v) return null;
    return v.querySelector('.pages') || v.querySelector('.doc') ||
      v.querySelector('.text') || v.querySelector('.imgv') || null;
  }

  function geom() {
    var v = d.getElementById('view');
    if (!v) return null;
    var vr = v.getBoundingClientRect();
    if (vr.width < 4 || vr.height < 4) return null;
    var s = surface();
    var sr = s ? s.getBoundingClientRect() : vr;
    if (sr.width < 4 || sr.height < 4) return null;
    return { v: vr, s: sr };
  }

  /* ---------------- painting ---------------- */

  function segDist(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var len = dx * dx + dy * dy;
    var t = len === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function tracePath(c, pts, X, Y, jitter) {
    c.beginPath();
    if (!pts.length) return;
    var jx = jitter ? jitter[0] : 0;
    var jy = jitter ? jitter[1] : 0;
    var x0 = X(pts[0]) + jx, y0 = Y(pts[0]) + jy;
    if (pts.length === 1) {
      c.moveTo(x0, y0);
      c.lineTo(x0 + 0.01, y0 + 0.01);
      return;
    }
    c.moveTo(x0, y0);
    for (var i = 1; i < pts.length - 1; i++) {
      var x1 = X(pts[i]) + jx, y1 = Y(pts[i]) + jy;
      var x2 = X(pts[i + 1]) + jx, y2 = Y(pts[i + 1]) + jy;
      c.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2);
    }
    c.lineTo(X(pts[pts.length - 1]) + jx, Y(pts[pts.length - 1]) + jy);
  }

  function drawStroke(c, s, g) {
    var t = PENS[s.tool] || PENS.pen;
    if (s.tool === 'eraser') return;
    var w = Math.max(0.9, s.w * g.s.width);
    var ox = g.s.left - g.v.left;
    var oy = g.s.top - g.v.top;
    var X = function (p) { return ox + p.x * g.s.width; };
    var Y = function (p) { return oy + p.y * g.s.height; };

    c.save();
    c.globalCompositeOperation = t.blend;
    c.strokeStyle = s.color;
    c.lineCap = t.cap;
    c.lineJoin = 'round';

    if (s.shape === 'circle') {
      c.globalAlpha = t.alpha;
      c.lineWidth = w;
      c.beginPath();
      c.arc(X({ x: s.cx, y: s.cy }), Y({ x: s.cx, y: s.cy }), Math.max(1, s.r * g.s.width), 0, Math.PI * 2);
      c.stroke();
      c.restore();
      return;
    }

    var passes = s.tool === 'pencil'
      ? [{ j: null, a: 0.55, w: 1 }, { j: [0.4, -0.3], a: 0.3, w: 0.8 }, { j: [-0.35, 0.4], a: 0.22, w: 0.9 }]
      : [{ j: null, a: 1, w: 1 }];

    for (var i = 0; i < passes.length; i++) {
      var p = passes[i];
      c.globalAlpha = t.alpha * p.a;
      c.lineWidth = w * p.w;
      tracePath(c, s.pts, X, Y, p.j);
      c.stroke();
    }
    c.restore();
  }

  function rebuildDry(g) {
    var dpr = window.devicePixelRatio || 1;
    dctx.setTransform(1, 0, 0, 1, 0, 0);
    dctx.clearRect(0, 0, dry.width, dry.height);
    dctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (var i = 0; i < state.strokes.length; i++) {
      drawStroke(dctx, state.strokes[i], g);
    }
  }

  function paint() {
    var g = geom();
    if (!g) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    var dpr = window.devicePixelRatio || 1;
    var W = Math.max(1, Math.round(g.v.width));
    var H = Math.max(1, Math.round(g.v.height));
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      dry.width = canvas.width;
      dry.height = canvas.height;
      dryDirty = true;
    }
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    canvas.style.left = Math.round(g.v.left) + 'px';
    canvas.style.top = Math.round(g.v.top) + 'px';

    if (dryDirty) {
      rebuildDry(g);
      dryDirty = false;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(dry, 0, 0);
    if (state.drawing) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawStroke(ctx, state.drawing, g);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
  }

  var paintQueued = false;

  function schedulePaint() {
    if (paintQueued) return;
    paintQueued = true;
    requestAnimationFrame(function () {
      paintQueued = false;
      paint();
    });
  }

  /* ---------------- drawing input ---------------- */

  var pointers = {};

  function normPoint(e, g) {
    return {
      x: (e.clientX - g.s.left) / g.s.width,
      y: (e.clientY - g.s.top) / g.s.height
    };
  }

  function localPoint(e, g) {
    return { x: e.clientX - g.v.left, y: e.clientY - g.v.top };
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (!state.active) return;
    var g = geom();
    if (!g) return;
    e.preventDefault();
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}

    var count = Object.keys(pointers).length;
    if (count >= 2) {
      // two fingers: drop whatever was started and pan the page instead
      if (state.drawing || state.erasing) {
        state.drawing = null;
        state.erasing = null;
        paint();
      }
      var ids = Object.keys(pointers);
      state.pan = {
        y0: (pointers[ids[0]].y + pointers[ids[1]].y) / 2,
        x0: (pointers[ids[0]].x + pointers[ids[1]].x) / 2,
        top: view.scrollTop,
        left: view.scrollLeft
      };
      return;
    }

    if (state.pen === 'eraser') {
      state.erasing = { type: 'erase', items: [] };
      eraseAt(e, g);
      return;
    }

    var p = normPoint(e, g);
    var tool = state.pen;

    if (state.compass) {
      state.drawing = { tool: tool, color: activeColor(), w: PENS[tool].width, shape: 'circle', cx: p.x, cy: p.y, r: 0 };
      paint();
      return;
    }

    state.drawing = { tool: tool, color: activeColor(), w: PENS[tool].width, pts: [p] };
    if (state.line) state.drawing.line = true;
    paint();
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!state.active) return;
    if (pointers[e.pointerId]) {
      pointers[e.pointerId].x = e.clientX;
      pointers[e.pointerId].y = e.clientY;
    }
    var g = geom();
    if (!g) return;

    if (state.pan) {
      var ids = Object.keys(pointers);
      if (ids.length >= 2) {
        e.preventDefault();
        var y = (pointers[ids[0]].y + pointers[ids[1]].y) / 2;
        var x = (pointers[ids[0]].x + pointers[ids[1]].x) / 2;
        view.scrollTop = state.pan.top - (y - state.pan.y0);
        view.scrollLeft = state.pan.left - (x - state.pan.x0);
        dryDirty = true;
        schedulePaint();
      }
      return;
    }

    if (state.erasing) {
      e.preventDefault();
      eraseAt(e, g);
      return;
    }
    if (!state.drawing) return;
    e.preventDefault();

    var p = normPoint(e, g);

    if (state.drawing.shape === 'circle') {
      var dx = (p.x - state.drawing.cx) * g.s.width;
      var dy = (p.y - state.drawing.cy) * g.s.height;
      state.drawing.r = Math.sqrt(dx * dx + dy * dy) / g.s.width;
      paint();
      return;
    }

    if (state.drawing.line) {
      state.drawing.pts = [state.drawing.pts[0], p];
      paint();
      return;
    }

    var pts = state.drawing.pts;
    var last = pts[pts.length - 1];
    var mx = (p.x - last.x) * g.s.width;
    var my = (p.y - last.y) * g.s.height;
    if (mx * mx + my * my < 1.2) return;
    pts.push(p);
    paint();
  });

  function endStroke(e) {
    if (e && e.pointerId != null) delete pointers[e.pointerId];
    if (state.pan) {
      if (Object.keys(pointers).length < 2) state.pan = null;
      return;
    }
    if (!state.active) return;

    if (state.erasing) {
      if (state.erasing.items.length) {
        state.undo.push(state.erasing);
        persist();
        refreshChrome();
      }
      state.erasing = null;
      dryDirty = true;
      paint();
      return;
    }
    if (!state.drawing) return;

    var s = state.drawing;
    state.drawing = null;

    if (s.shape === 'circle') {
      if (s.r * 1000 < 2) return;
    } else if (s.line) {
      var a = s.pts[0], b = s.pts[s.pts.length - 1];
      var dist = Math.hypot((b.x - a.x) * 1, (b.y - a.y) * 1);
      if (dist < 0.002) return;
    }

    state.strokes.push(s);
    state.undo.push({ type: 'add' });
    dryDirty = true;
    paint();
    persist();
    refreshChrome();
  }

  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);

  function eraseAt(e, g) {
    var p = localPoint(e, g);
    var radius = PENS.eraser.width * g.s.width * 0.75;
    var removed = [];
    for (var i = state.strokes.length - 1; i >= 0; i--) {
      if (hit(state.strokes[i], p.x, p.y, g, radius)) {
        removed.push({ index: i, stroke: state.strokes[i] });
        state.strokes.splice(i, 1);
      }
    }
    if (removed.length) {
      for (var j = 0; j < removed.length; j++) state.erasing.items.push(removed[j]);
      dryDirty = true;
      paint();
    }
  }

  function hit(s, px, py, g, radius) {
    var half = Math.max(0.9, s.w * g.s.width) / 2;
    var r = radius + half;
    var ox = g.s.left - g.v.left;
    var oy = g.s.top - g.v.top;
    if (s.shape === 'circle') {
      var cx = ox + s.cx * g.s.width;
      var cy = oy + s.cy * g.s.height;
      var cr = Math.max(1, s.r * g.s.width);
      var dist = Math.hypot(px - cx, py - cy);
      return Math.abs(dist - cr) <= r;
    }
    var pts = s.pts;
    if (pts.length === 1) {
      return Math.hypot(px - (ox + pts[0].x * g.s.width), py - (oy + pts[0].y * g.s.height)) <= r;
    }
    for (var i = 0; i < pts.length - 1; i++) {
      var x1 = ox + pts[i].x * g.s.width, y1 = oy + pts[i].y * g.s.height;
      var x2 = ox + pts[i + 1].x * g.s.width, y2 = oy + pts[i + 1].y * g.s.height;
      if (segDist(px, py, x1, y1, x2, y2) <= r) return true;
    }
    return false;
  }

  /* ---------------- undo / clear ---------------- */

  function undo() {
    var action = state.undo.pop();
    if (!action) return;
    if (action.type === 'add') {
      state.strokes.pop();
    } else if (action.type === 'clear') {
      state.strokes = action.strokes;
    } else if (action.items) {
      action.items.sort(function (a, b) { return a.index - b.index; });
      for (var i = 0; i < action.items.length; i++) {
        var it = action.items[i];
        state.strokes.splice(Math.min(it.index, state.strokes.length), 0, it.stroke);
      }
    }
    dryDirty = true;
    paint();
    persist();
    refreshChrome();
  }

  function clearAll() {
    if (!state.strokes.length) return;
    state.undo.push({ type: 'clear', strokes: state.strokes.slice() });
    state.strokes = [];
    dryDirty = true;
    paint();
    persist();
    refreshChrome();
    toast('Ink cleared. Undo brings it back.');
  }

  /* ---------------- persistence ---------------- */

  function docKey() {
    var t = d.getElementById('title');
    if (!t) return null;
    var name = (t.textContent || '').trim();
    if (!name || name === 'Opena') return null;
    return name;
  }

  var saveTimer = null;

  function persist() {
    if (!state.key) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        if (!state.strokes.length) {
          localStorage.removeItem('opena:ink:v1:' + state.key);
          return;
        }
        var payload = JSON.stringify({ v: 1, strokes: state.strokes });
        if (payload.length > 400000) return;
        localStorage.setItem('opena:ink:v1:' + state.key, payload);
      } catch (err) {
        /* quota or private mode: ink still lives in memory for this session */
      }
    }, 400);
  }

  function load(key) {
    state.strokes = [];
    state.undo = [];
    state.drawing = null;
    state.erasing = null;
    state.pan = null;
    if (key) {
      try {
        var raw = localStorage.getItem('opena:ink:v1:' + key);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && parsed.strokes && parsed.strokes.length) {
            state.strokes = parsed.strokes.filter(function (s) {
              if (!s || !PENS[s.tool]) return false;
              if (s.shape === 'circle') return typeof s.r === 'number';
              return s.pts && s.pts.length;
            });
          }
        }
      } catch (err) {
        state.strokes = [];
      }
    }
    dryDirty = true;
    paint();
    refreshChrome();
  }

  function refreshChrome() {
    var key = docKey();
    var drawable = !!key && !!surface();
    dock.classList.toggle('on', drawable);
    d.body.classList.toggle('op-hasdock', drawable);
    // a re-render can drop the surface for a frame; only leaving the document
    // should end drawing mode, so that zooming never turns the pen off
    if (!key) setActive(false);
    undoBtn.disabled = !state.undo.length;
    clearBtn.disabled = !state.strokes.length;
    measureDock();
  }

  /* ---------------- following the app ---------------- */

  view.addEventListener('scroll', schedulePaint, { passive: true });
  window.addEventListener('resize', function () {
    if (state.protractor) {
      protState.x = Math.min(protState.x, window.innerWidth - 60);
      protState.y = Math.min(protState.y, window.innerHeight - PH - 24);
      placeProtractor();
    }
    schedulePaint();
  });
  window.addEventListener('orientationchange', function () { setTimeout(paint, 250); });

  d.addEventListener('click', function () {
    setTimeout(schedulePaint, 120);
    setTimeout(schedulePaint, 700);
  }, true);

  var titleEl = d.getElementById('title');
  if (titleEl) {
    new MutationObserver(function () {
      var key = docKey();
      if (key !== state.key) {
        state.key = key;
        load(key);
      } else {
        refreshChrome();
        schedulePaint();
      }
    }).observe(titleEl, { childList: true, characterData: true, subtree: true });
  }

  var ro = null;
  var observedSurface = null;

  function watchSurface() {
    var s = surface();
    if (s === observedSurface) return;
    observedSurface = s;
    if (ro) ro.disconnect();
    if (!s || typeof ResizeObserver === 'undefined') return;
    ro = new ResizeObserver(function () {
      dryDirty = true;
      schedulePaint();
    });
    ro.observe(s);
  }

  var viewTimer = null;
  new MutationObserver(function () {
    clearTimeout(viewTimer);
    viewTimer = setTimeout(function () {
      watchSurface();
      refreshChrome();
      dryDirty = true;
      schedulePaint();
    }, 120);
  }).observe(view, { childList: true, subtree: true });

  watchSurface();
  state.key = docKey();
  if (state.key) load(state.key);
  buildSwatches();
  penButtons.pen.classList.add('on');
  syncGuideButtons();
  refreshChrome();
  paint();
})();

/* ============================================================
 * Reader controls and motion pass — 2026-12-31
 *
 * Adds the three controls Fares asked for (previous, next, download
 * the original file) as one strip under the page, and puts the motion
 * effects on elements that already exist. Nothing else is added and
 * nothing in the built bundle is touched; if this file fails the app
 * behaves exactly as before.
 * ============================================================ */
(function () {
  'use strict';
  if (window.__openaReaderNav) return;
  window.__openaReaderNav = true;

  var d = document;
  var RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  function css(id, text) {
    if (d.getElementById(id)) return;
    var s = d.createElement('style');
    s.id = id;
    s.textContent = text;
    (d.head || d.documentElement).appendChild(s);
  }

  css('op-nav-css', [
    /* ---- the reader strip, under the page ---- */
    '#pgnav{position:fixed;left:50%;bottom:calc(72px + env(safe-area-inset-bottom));transform:translateX(-50%);',
    '  display:flex;align-items:center;gap:6px;padding:6px;border-radius:16px;z-index:16;',
    '  background:color-mix(in srgb,var(--card) 93%,transparent);border:1px solid var(--line);',
    '  box-shadow:0 6px 22px rgba(20,18,12,.16);backdrop-filter:blur(10px)}',
    '#pgnav[hidden]{display:none}',
    '#pgnav button{font:inherit;font-size:20px;line-height:1;border:1px solid var(--line);background:var(--card);color:var(--ink);',
    '  width:44px;height:40px;border-radius:12px;cursor:pointer;display:grid;place-items:center;',
    '  transition:transform .12s ease,background .15s ease}',
    '#pgnav button:hover{background:var(--acc2)}',
    '#pgnav button:active{transform:scale(.93)}',
    '#pgnav button[disabled]{opacity:.32;cursor:default}',
    '#pgnav #pgind{min-width:70px;text-align:center;color:var(--mute);font-size:13px;font-variant-numeric:tabular-nums}',
    '#pgnav #pgdl{margin-left:2px}',

    /* ---- 2. closing a file is press-and-hold ---- */
    '#panel .row .x{position:relative;isolation:isolate;border-radius:50%;padding:2px 8px}',
    '#panel .row .x::before{content:"";position:absolute;inset:-4px;z-index:-1;border-radius:50%;background:currentColor;',
    '  opacity:.26;transform:scaleX(var(--hold,0));transform-origin:100% 50%;transition:transform .05s linear,opacity .18s ease}',
    '#panel .row .x.holding{color:#d8453a}',
    '#panel .row .x.armed::before{opacity:.5}',

    /* ---- 3. the primary button leans toward the cursor ---- */
    '.btn.primary{will-change:translate}',

    /* ---- 6. Open turns into a progress bar while the file is read ---- */
    '#btn-open.op-loading,#btn-open2.op-loading{position:relative;overflow:hidden;isolation:isolate;cursor:progress}',
    '#btn-open.op-loading::after,#btn-open2.op-loading::after{content:"";position:absolute;inset:0;z-index:-1;',
    '  background:currentColor;opacity:.2;transform:scaleX(var(--up,0));transform-origin:left center;transition:transform .16s linear}',

    /* ---- 10. the bookmark star wobbles when it is toggled ---- */
    '@keyframes opStar{0%{transform:scale(1)}22%{transform:scale(.78)}46%{transform:scale(1.22) rotate(-9deg)}',
    '  64%{transform:scale(.94) rotate(6deg)}80%{transform:scale(1.08) rotate(-3deg)}100%{transform:scale(1)}}',
    '#btn-bm.op-pop{animation:opStar .6s cubic-bezier(.22,.68,.32,1) both;transform-origin:50% 50%}',

    '@media (prefers-reduced-motion: reduce){',
    '  #panel .row .x::before{transition:opacity .2s ease}',
    '  #pgnav button{transition:none}',
    '  #btn-bm.op-pop{animation:none}',
    '}'
  ].join('\n'));

  /* ---------- remember the files the app is given, so we can hand them back ---------- */
  var files = [];
  function remember(list) {
    if (!list) return;
    for (var i = 0; i < list.length; i++) {
      if (!list[i] || !list[i].name) continue;
      files = files.filter(function (f) { return f.name !== list[i].name; });
      files.push(list[i]);
    }
  }
  d.addEventListener('change', function (e) {
    if (e.target && e.target.type === 'file') remember(e.target.files);
  }, true);
  d.addEventListener('drop', function (e) {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) remember(e.dataTransfer.files);
  }, true);

  function currentName() {
    var t = (d.title || '').split('·')[0].trim();
    return t || '';
  }
  function currentFile() {
    var n = currentName();
    for (var i = files.length - 1; i >= 0; i--) if (files[i].name === n) return files[i];
    return files.length ? files[files.length - 1] : null;
  }

  /* ---------- the strip under the page ---------- */
  var dock = d.createElement('div');
  dock.id = 'pgnav';
  dock.hidden = true;
  dock.setAttribute('role', 'group');
  dock.setAttribute('aria-label', 'Page navigation');
  dock.innerHTML =
    '<button id="pgprev" aria-label="Previous page" title="Previous page">\u2039</button>' +
    '<span id="pgind" aria-live="polite">1 / 1</span>' +
    '<button id="pgnext" aria-label="Next page" title="Next page">\u203A</button>' +
    '<button id="pgdl" aria-label="Download the original file" title="Download the original file">\u2913</button>';
  d.body.appendChild(dock);

  var prevB = dock.querySelector('#pgprev');
  var nextB = dock.querySelector('#pgnext');
  var dlB = dock.querySelector('#pgdl');
  var ind = dock.querySelector('#pgind');

  function pages() {
    return [].slice.call(d.querySelectorAll('#view .page'));
  }
  function currentIndex() {
    var ps = pages();
    if (!ps.length) return -1;
    var view = d.querySelector('#view');
    var mid = (view ? view.getBoundingClientRect().top : 0) + (view ? view.clientHeight / 2 : 300);
    for (var i = ps.length - 1; i >= 0; i--) if (ps[i].getBoundingClientRect().top <= mid) return i;
    return 0;
  }
  function goTo(i) {
    var ps = pages();
    if (!ps.length) return;
    i = Math.max(0, Math.min(ps.length - 1, i));
    var view = d.querySelector('#view');
    var top = ps[i].offsetTop - 8;
    if (view) {
      if (RM || !view.scrollTo) view.scrollTop = top;
      else view.scrollTo({ top: top, behavior: 'smooth' });
    }
    sync();
  }
  function sync() {
    var ps = pages();
    if (!ps.length) { dock.hidden = true; return; }
    dock.hidden = false;
    var i = currentIndex();
    ind.textContent = (i + 1) + ' / ' + ps.length;
    prevB.disabled = i <= 0;
    nextB.disabled = i >= ps.length - 1;
    var f = currentFile();
    dlB.disabled = !f;
    dlB.title = f ? ('Download ' + f.name) : 'Download the original file';
  }

  prevB.addEventListener('click', function () { goTo(currentIndex() - 1); });
  nextB.addEventListener('click', function () { goTo(currentIndex() + 1); });
  dlB.addEventListener('click', function () {
    var f = currentFile();
    if (!f) return;
    var a = d.createElement('a');
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    d.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  });

  var viewEl = d.querySelector('#view');
  if (viewEl) viewEl.addEventListener('scroll', function () { requestAnimationFrame(sync); }, { passive: true });
  new MutationObserver(function () { requestAnimationFrame(sync); })
    .observe(d.body, { childList: true, subtree: true });
  setInterval(sync, 1200);
  sync();

  /* ---------- 2. closing a file is press-and-hold ---------- */
  (function () {
    var HOLD = 620, el = null, start = 0, raf = 0, armed = false, done = false;
    function set(e, v) { if (e) e.style.setProperty('--hold', v.toFixed(3)); }
    function tick(t) {
      if (!el) return;
      var p = Math.min(1, (t - start) / HOLD);
      set(el, p);
      if (p >= 1) { done = true; el.classList.add('armed'); end(); return; }
      raf = requestAnimationFrame(tick);
    }
    function end() {
      var e = el; cancelAnimationFrame(raf); el = null;
      if (!e) return;
      if (done) { armed = true; e.click(); armed = false; }
      e.classList.remove('holding', 'armed');
      set(e, 0);
      done = false;
    }
    d.addEventListener('pointerdown', function (e) {
      var x = e.target.closest && e.target.closest('#panel .row .x');
      if (!x || (e.button !== undefined && e.button !== 0)) return;
      el = x; start = performance.now(); done = false;
      x.classList.add('holding'); set(x, 0);
      raf = requestAnimationFrame(tick);
    }, true);
    d.addEventListener('pointerup', function () { if (el && !done) end(); }, true);
    d.addEventListener('pointercancel', function () { if (el && !done) end(); }, true);
    d.addEventListener('click', function (e) {
      var x = e.target.closest && e.target.closest('#panel .row .x');
      if (!x || armed || e.detail === 0) return;
      e.stopPropagation(); e.preventDefault();
    }, true);
  })();

  /* ---------- 3. the primary button leans toward the cursor ---------- */
  (function () {
    if (RM || !window.matchMedia || matchMedia('(pointer:coarse)').matches) return;
    var SEL = '.btn.primary', el = null, raf = 0, mx = 0, my = 0, tx = 0, ty = 0, MAX = 5;
    function loop() {
      mx += (tx - mx) * 0.18; my += (ty - my) * 0.18;
      if (el) el.style.translate = mx.toFixed(2) + 'px ' + my.toFixed(2) + 'px';
      if (Math.abs(tx - mx) > 0.08 || Math.abs(ty - my) > 0.08 || tx || ty) raf = requestAnimationFrame(loop);
      else { raf = 0; if (el) { el.style.translate = ''; el = null; } }
    }
    d.addEventListener('pointermove', function (e) {
      var next = e.target.closest ? e.target.closest(SEL) : null;
      if (next !== el) { if (el) el.style.translate = ''; el = next; mx = my = tx = ty = 0; }
      if (!el) return;
      var r = el.getBoundingClientRect();
      tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2))) * MAX;
      ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2))) * MAX;
      if (!raf) raf = requestAnimationFrame(loop);
    }, { passive: true });
    d.addEventListener('pointerleave', function () { if (el) el.style.translate = ''; el = null; tx = ty = 0; }, true);
  })();

  /* ---------- 6. Open becomes a progress bar while the file is read ---------- */
  (function () {
    var btns = [d.getElementById('btn-open'), d.getElementById('btn-open2')].filter(Boolean);
    if (!btns.length) return;
    function set(v) { btns.forEach(function (b) { b.style.setProperty('--up', Math.max(0, Math.min(1, v)).toFixed(3)); }); }
    function startBar() {
      btns.forEach(function (b) { b.classList.add('op-loading'); });
      set(0.05);
      var t0 = performance.now();
      var n0 = d.querySelectorAll('#view .page').length;
      (function watch() {
        var n = d.querySelectorAll('#view .page').length;
        var p = Math.min(0.9, 0.05 + (performance.now() - t0) / 1600);
        set(p);
        if (n !== n0 || performance.now() - t0 > 2600) {
          set(1);
          setTimeout(function () {
            btns.forEach(function (b) { b.classList.remove('op-loading'); });
            set(0);
          }, 260);
          return;
        }
        requestAnimationFrame(watch);
      })();
    }
    d.addEventListener('change', function (e) {
      if (e.target && e.target.type === 'file' && e.target.files && e.target.files.length) startBar();
    }, true);
    d.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) startBar();
    }, true);
  })();

  /* ---------- 7. the panel and the menus open out of their button ---------- */
  (function () {
    if (RM) return;
    function fromButton(el, btn) {
      if (!el || !btn) return;
      var a = btn.getBoundingClientRect(), b = el.getBoundingClientRect();
      if (!a.width || !b.width) return;
      var dx = (a.left + a.width / 2) - (b.left + b.width / 2);
      var dy = (a.top + a.height / 2) - (b.top + b.height / 2);
      var sx = Math.max(0.25, a.width / b.width), sy = Math.max(0.2, a.height / b.height);
      el.animate([
        { transformOrigin: '50% 50%', transform: 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(' + sx.toFixed(3) + ',' + sy.toFixed(3) + ')', opacity: 0.3 },
        { transformOrigin: '50% 50%', transform: 'translate(0,0) scale(1.01,1.01)', opacity: 1, offset: 0.75 },
        { transformOrigin: '50% 50%', transform: 'none', opacity: 1 }
      ], { duration: 340, easing: 'cubic-bezier(.2,.9,.25,1.02)' });
    }
    function watch(el, btn) {
      if (!el) return;
      var was = el.classList.contains('on');
      new MutationObserver(function () {
        var on = el.classList.contains('on');
        if (on && !was) fromButton(el, btn);
        was = on;
      }).observe(el, { attributes: true, attributeFilter: ['class'] });
    }
    watch(d.getElementById('panel'), d.getElementById('btn-files'));
    watch(d.getElementById('menu'), d.getElementById('btn-tools'));
    watch(d.getElementById('aapanel'), d.getElementById('btn-aa'));
  })();

  /* ---------- 8. the search field grows out of its icon ---------- */
  (function () {
    if (RM) return;
    var btn = d.getElementById('btn-search'), bar = d.getElementById('sbar'), input = d.getElementById('sq');
    if (!btn || !bar || !input) return;
    btn.addEventListener('click', function () {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          if (!bar.classList.contains('on')) return;
          var a = btn.getBoundingClientRect(), b = input.getBoundingClientRect();
          if (!a.width || !b.width) return;
          var dx = (a.left + a.width / 2) - (b.left + b.width / 2);
          var dy = (a.top + a.height / 2) - (b.top + b.height / 2);
          var sx = Math.max(0.08, a.width / b.width), sy = Math.max(0.3, a.height / b.height);
          input.animate([
            { transformOrigin: '50% 50%', transform: 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(' + sx.toFixed(3) + ',' + sy.toFixed(3) + ')', opacity: 0.2 },
            { transformOrigin: '50% 50%', transform: 'translate(0,0) scale(1.02,1.02)', opacity: 1, offset: 0.72 },
            { transformOrigin: '50% 50%', transform: 'none', opacity: 1 }
          ], { duration: 540, easing: 'cubic-bezier(.18,.9,.22,1.04)' });
        });
      });
    });
  })();

  /* ---------- 9. numbers tilt while the list scrolls fast ---------- */
  (function () {
    if (RM) return;
    var SEL = '#panel .sz, .bar .pg';
    function attach(scroller) {
      if (!scroller) return;
      var lastY = scroller.scrollTop, lastT = performance.now(), vel = 0, raf = 0, els = [], stop;
      function loop() {
        vel *= 0.88;
        var deg = Math.max(-9, Math.min(9, vel * 1.6));
        if (Math.abs(deg) < 0.05) deg = 0;
        els.forEach(function (el) { el.style.rotate = deg ? deg.toFixed(2) + 'deg' : ''; });
        if (deg !== 0 || Math.abs(vel) > 0.02) raf = requestAnimationFrame(loop);
        else { raf = 0; els.forEach(function (el) { el.style.rotate = ''; }); }
      }
      scroller.addEventListener('scroll', function () {
        var y = scroller.scrollTop, t = performance.now(), dt = Math.max(8, t - lastT);
        vel = (y - lastY) / dt * 16; lastY = y; lastT = t;
        if (!raf) {
          els = [].slice.call(d.querySelectorAll(SEL));
          if (!els.length) return;
          raf = requestAnimationFrame(loop);
        }
        clearTimeout(stop);
        stop = setTimeout(function () { vel = 0; els.forEach(function (el) { el.style.rotate = ''; }); }, 620);
      }, { passive: true });
    }
    attach(d.getElementById('panel'));
    attach(d.getElementById('view'));
  })();

  /* ---------- 10. the bookmark star wobbles when it is toggled ---------- */
  (function () {
    var b = d.getElementById('btn-bm');
    if (!b) return;
    b.addEventListener('click', function () {
      if (RM) return;
      requestAnimationFrame(function () {
        b.classList.remove('op-pop');
        void b.offsetWidth;
        b.classList.add('op-pop');
      });
    });
    b.addEventListener('animationend', function () { b.classList.remove('op-pop'); });
  })();
})();
