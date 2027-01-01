/* Opena motion layer: curtain transition + scale/fade entrances (from the reel).
   Additive only - it does not touch app.js logic. */
(function () {
  "use strict";
  if (window.__openaMotion) return;
  window.__openaMotion = true;

  var RM = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var style = document.createElement("style");
  style.textContent = [
    "@keyframes mvCurtainUp{from{transform:translateY(100%)}to{transform:translateY(0)}}",
    "@keyframes mvCurtainOut{from{transform:translateY(0)}to{transform:translateY(-100%)}}",
    "#mv-curtain{position:fixed;inset:0;z-index:60;background:var(--bg,#f6f3ec);transform:translateY(100%);pointer-events:none}",
    "#mv-curtain.run{animation:mvCurtainUp .28s cubic-bezier(.4,0,.2,1) forwards}",
    "#mv-curtain.out{animation:mvCurtainOut .3s cubic-bezier(.4,0,.2,1) forwards}",
    "@keyframes mvCardIn{from{opacity:0;transform:scale(.94) translateY(10px)}to{opacity:1;transform:none}}",
    "#menu.on,#aapanel.on{animation:mvCardIn .52s cubic-bezier(.22,.61,.36,1) both;transform-origin:top right}",
    "#sbar.on{animation:mvCardIn .52s cubic-bezier(.22,.61,.36,1) both}",
    "#toast.on{animation:mvCardIn .52s cubic-bezier(.22,.61,.36,1) both}",
    "@media (prefers-reduced-motion: reduce){#mv-curtain{display:none}#menu.on,#aapanel.on,#sbar.on,#toast.on{animation:none!important}}"
  ].join("\n");
  document.head.appendChild(style);

  var c = document.createElement("div");
  c.id = "mv-curtain";
  c.setAttribute("aria-hidden", "true");
  document.body.appendChild(c);

  var busy = false;
  function run(cb) {
    if (RM) { if (cb) cb(); return; }
    busy = true;
    c.classList.remove("out");
    c.classList.add("run");
    setTimeout(function () {
      if (cb) cb();
      c.classList.remove("run");
      c.classList.add("out");
      setTimeout(function () { c.classList.remove("out"); busy = false; }, 340);
    }, 290);
  }

  function replay(el) {
    var ev = new MouseEvent("click", { bubbles: true, cancelable: true, view: window });
    window.__mvReplay = true;
    try { el.dispatchEvent(ev); } finally { window.__mvReplay = false; }
  }

  document.addEventListener("click", function (e) {
    if (window.__mvReplay || busy) return;
    var t = e.target;
    if (!t || !t.closest) return;

    var row = t.closest("#list .row, #rec .row, #homerec .row");
    if (row && !t.closest(".x")) { e.preventDefault(); e.stopPropagation(); run(function () { replay(row); }); return; }

    var panelBtn = t.closest("#btn-files, #scrim");
    if (panelBtn) { e.preventDefault(); e.stopPropagation(); run(function () { replay(panelBtn); }); return; }
  }, true);
})();
