/* Royal Poker Mania — splash screen: rising sparks, loader, enter transition */
(function () {
  'use strict';
  var splash = document.getElementById('splash');
  var enter = document.getElementById('enter');
  var loader = document.getElementById('loader');
  var bar = loader.querySelector('i');
  var canvas = document.getElementById('sparks');
  var ctx = canvas.getContext('2d');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- sparks ----------
  var W = 0, H = 0, dpr = 1, parts = [], raf = 0, running = true;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function spawn(initial) {
    var cyan = Math.random() < 0.65;
    return {
      x: Math.random() * W,
      y: initial ? Math.random() * H : H + 10,
      r: Math.random() * 1.8 + 0.4,
      vy: -(Math.random() * 0.45 + 0.12),
      vx: (Math.random() - 0.5) * 0.18,
      a: Math.random() * 0.6 + 0.2,
      tw: Math.random() * Math.PI * 2,
      c: cyan ? '72,212,208' : '110,231,183'
    };
  }
  function frame() {
    if (!running) return;
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.x += p.vx + Math.sin(p.tw) * 0.12; p.y += p.vy; p.tw += 0.02;
      if (p.y < -10) parts[i] = spawn(false);
      var tw = 0.55 + 0.45 * Math.sin(p.tw * 2.2);
      ctx.beginPath();
      ctx.fillStyle = 'rgba(' + p.c + ',' + (p.a * tw).toFixed(3) + ')';
      ctx.shadowColor = 'rgba(' + p.c + ',.9)'; ctx.shadowBlur = 8;
      ctx.arc(p.x, p.y, p.r, 0, 6.2832);
      ctx.fill();
    }
    raf = requestAnimationFrame(frame);
  }
  if (!reduce) {
    resize();
    var n = Math.round(Math.min(90, Math.max(40, (W * H) / 14000)));
    for (var i = 0; i < n; i++) parts.push(spawn(true));
    window.addEventListener('resize', resize);
    frame();
  }

  // ---------- loader: fonts + card art + a minimum beat so the card is seen ----------
  var MIN_MS = 2200, t0 = performance.now(), progress = 0, ready = false;
  function waitImg(src) {
    return new Promise(function (res) { var im = new Image(); im.onload = im.onerror = res; im.src = src; });
  }
  var assets = [waitImg('assets/ace-card.svg'), waitImg('assets/card-back.svg')];
  if (document.fonts && document.fonts.ready) assets.push(document.fonts.ready);
  Promise.all(assets).then(function () { ready = true; });
  // never hang on a slow font CDN
  setTimeout(function () { ready = true; }, 5000);

  function tickLoader() {
    var elapsed = performance.now() - t0;
    var target = Math.min(1, elapsed / MIN_MS);
    if (!ready) target = Math.min(target, 0.92);
    progress += (target - progress) * 0.25;
    bar.style.width = (progress * 100).toFixed(1) + '%';
    if (ready && elapsed >= MIN_MS) {
      bar.style.width = '100%';
      loader.classList.add('done');
      enter.disabled = false;
      enter.querySelector('.lbl').textContent = 'Enter the Club';
      try { enter.focus({ preventScroll: true }); } catch (e) {}
      return;
    }
    requestAnimationFrame(tickLoader);
  }
  tickLoader();

  // ---------- enter ----------
  var entered = false;
  function go() {
    if (entered || enter.disabled) return;
    entered = true;
    document.getElementById('app').hidden = false;
    splash.classList.add('out');
    setTimeout(function () {
      running = false; cancelAnimationFrame(raf);
      splash.style.display = 'none';
    }, 950);
    document.dispatchEvent(new CustomEvent('splash:done'));
  }
  enter.addEventListener('click', go);
  document.addEventListener('keydown', function (e) {
    if (!entered && !enter.disabled && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(); }
  });
})();
