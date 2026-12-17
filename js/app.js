/* ============================================================
   App root
   ------------------------------------------------------------
   Owns the page state (ready flag, theme) and composes every
   section together. Pointer-driven effects (spotlight, portrait
   tilt, cursor, dot canvas) write straight to the DOM on the
   element that consumes them, so mouse movement never re-renders
   React and never invalidates style for the whole document.
   ============================================================ */

/**
 * HeroFx
 * Canvas dot-field behind the hero. A calm grid of dots with a slow
 * wave; dots near the pointer swell and turn accent yellow.
 * Pauses while the loader is up, when the hero scrolls out of view,
 * and draws a single static frame for prefers-reduced-motion.
 * Touch / small screens draw at ~30fps (the wave is very slow, so it
 * looks identical) to halve CPU and battery use.
 */
function HeroFx(p) {
  var ref = useRef(null),
      ctrl = useRef(null);

  useEffect(function () {
    var cv = ref.current;
    if (!cv) return;
    var ctx = cv.getContext('2d'),
        reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        dark = p.theme !== 'light',
        gap = 36,
        dots = [],
        w = 0, h = 0, dpr = 0,
        t = 0,
        raf = 0, running = false, onScreen = true, active = !!p.active,
        slow = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 760,
        minDelta = slow ? 30 : 0,          // ~30fps on phones/tablets, 60fps on desktop
        lastDraw = -1e9,
        mouse = { x: -9999, y: -9999 },
        px = 0, py = 0, hasPending = false,
        resizeRaf = 0,
        ro = null, io = null,
        TAU = Math.PI * 2;

    function build() {
      var r = cv.parentElement.getBoundingClientRect(),
          nw = Math.max(1, r.width),
          nh = Math.max(1, r.height),
          ndpr = Math.min(window.devicePixelRatio || 1, 2);
      // Ignore no-op resizes (e.g. mobile browser bar showing/hiding):
      // re-assigning canvas.width/height reallocates the backing store.
      if (nw === w && nh === h && ndpr === dpr) return;
      w = nw; h = nh; dpr = ndpr;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dots = [];
      var cols = Math.ceil(w / gap) + 1,
          rows = Math.ceil(h / gap) + 1,
          ox = (w - (cols - 1) * gap) / 2,
          oy = (h - (rows - 1) * gap) / 2;
      for (var y = 0; y < rows; y++) {
        for (var x = 0; x < cols; x++) dots.push({ x: ox + x * gap, y: oy + y * gap });
      }
      if (reduce) draw();
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      var base = dark ? '242,239,230' : '15,26,51',
          baseA = dark ? .2 : .16,
          R = 180, R2 = R * R,
          hasMouse = mouse.x > -9000,
          i, d, dx, dy, dist, inf, wave, x, y, r;

      // --- calm base grid (one path, one fill) ---
      ctx.fillStyle = 'rgba(' + base + ',' + baseA + ')';
      ctx.beginPath();
      for (i = 0; i < dots.length; i++) {
        d = dots[i];
        if (hasMouse) {
          dx = d.x - mouse.x; dy = d.y - mouse.y;
          if (dx * dx + dy * dy < R2) continue;       // drawn in accent pass
        }
        wave = reduce ? 0 : Math.sin(d.x * .011 + d.y * .009 + t * .0008);
        x = d.x;
        y = d.y + wave * 3;
        r = Math.max(.5, (dark ? 1.1 : 1.2) + wave * .25);
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, TAU);
      }
      ctx.fill();

      // --- glow dots near the pointer (skipped entirely when there is no pointer) ---
      if (!hasMouse) return;
      for (i = 0; i < dots.length; i++) {
        d = dots[i];
        dx = d.x - mouse.x; dy = d.y - mouse.y;
        dist = dx * dx + dy * dy;
        if (dist >= R2) continue;
        inf = 1 - Math.sqrt(dist) / R;
        wave = reduce ? 0 : Math.sin(d.x * .011 + d.y * .009 + t * .0008);
        x = d.x;
        y = d.y + wave * 3;
        r = (dark ? 1.1 : 1.2) + inf * inf * 2.7 + wave * .25;
        ctx.fillStyle = 'rgba(245,196,0,' + (.16 + inf * .72).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
      }
    }

    function loop(now) {
      if (!running) return;
      raf = requestAnimationFrame(loop);
      if (minDelta && now - lastDraw < minDelta - 1) return;
      lastDraw = now;
      if (hasPending) {
        hasPending = false;
        var r = cv.getBoundingClientRect();
        mouse.x = px - r.left;
        mouse.y = py - r.top;
      }
      t = now || 0;
      draw();
    }
    function start() {
      if (running || reduce || !onScreen || !active) return;
      running = true;
      lastDraw = -1e9;
      raf = requestAnimationFrame(loop);
    }
    function stop() {
      running = false;
      cancelAnimationFrame(raf);
    }
    function move(e) {
      px = e.clientX;
      py = e.clientY;
      hasPending = true;
    }
    function leave() {
      mouse.x = -9999;
      mouse.y = -9999;
      hasPending = false;
    }
    function onResize() {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(function () { resizeRaf = 0; build(); });
    }

    build();
    start();
    if (window.ResizeObserver) {
      ro = new ResizeObserver(onResize);
      ro.observe(cv.parentElement);
    } else {
      window.addEventListener('resize', onResize);
    }
    if (!reduce) {
      window.addEventListener('mousemove', move, { passive: true });
      document.addEventListener('mouseleave', leave);
    }

    io = new IntersectionObserver(function (en) {
      onScreen = en[0].isIntersecting;
      if (onScreen) start(); else stop();
    }, { threshold: 0 });
    io.observe(cv);

    ctrl.current = {
      active: function (v) {
        if (active === v) return;
        active = v;
        if (v) start(); else stop();
      }
    };

    return function () {
      stop();
      ctrl.current = null;
      cancelAnimationFrame(resizeRaf);
      if (io) io.disconnect();
      if (ro) ro.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('mousemove', move);
      document.removeEventListener('mouseleave', leave);
    };
  }, [p.theme]);

  // The loader covers the hero on first load: don't animate behind it.
  useEffect(function () {
    if (ctrl.current) ctrl.current.active(!!p.active);
  }, [p.active]);

  return h('canvas', { className: 'fx', ref: ref, 'aria-hidden': true });
}

/**
 * go
 * Smooth-scroll to a section (respects reduced motion).
 * Module-level so handlers never need to be recreated.
 */
function go(id) {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      behavior = reduce ? 'auto' : 'smooth';
  if (id === 'top') { window.scrollTo({ top: 0, behavior: behavior }); return; }
  var el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: behavior });
}

/**
 * spot
 * Spotlight position for skill cards. Pointer events are coalesced to
 * one rect read + CSS variable write per animation frame.
 */
var __spotEl = null, __spotX = 0, __spotY = 0, __spotRaf = 0;
function spot(e) {
  __spotEl = e.currentTarget;
  __spotX = e.clientX;
  __spotY = e.clientY;
  if (__spotRaf) return;
  __spotRaf = requestAnimationFrame(function () {
    __spotRaf = 0;
    var el = __spotEl;
    if (!el) return;
    var r = el.getBoundingClientRect();
    el.style.setProperty('--mx', (__spotX - r.left) + 'px');
    el.style.setProperty('--my', (__spotY - r.top) + 'px');
  });
}

/**
 * AuraButton
 * Toggles the rainbow aura behind the portrait. State lives here (not
 * in App) and the `on` class is toggled on the root element directly,
 * so flipping it never re-renders the page.
 */
function AuraButton() {
  var s = useState(false), on = s[0], setOn = s[1];

  useEffect(function () {
    if (!on) return;
    var startY = window.scrollY;
    function onScroll() {
      if (Math.abs(window.scrollY - startY) > 120) {
        setOn(false);
        var root = document.getElementById('app');
        if (root) root.classList.remove('on');
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    return function () { window.removeEventListener('scroll', onScroll); };
  }, [on]);

  function toggle() {
    var next = !on;
    setOn(next);
    var root = document.getElementById('app');
    if (root) root.classList.toggle('on', next);
  }

  return h(Magnetic, { str: .25, cls: 'aura-wrap' },
    h('button', { className: 'aurabtn', onClick: toggle, 'aria-pressed': on },
      h('s'), on ? 'Aura on' : 'Show aura'));
}

/**
 * AuraCanvas
 * High-FPS, additive-blended canvas energy aura around the portrait.
 * Uses pre-rendered glow sprites (no per-frame shadowBlur), procedural
 * branching lightning arcs, organic plasma flame streams, and energy waves.
 * Runs only while #app.on is active and #top is visible.
 */
function AuraCanvas() {
  var ref = useRef(null);

  useEffect(function () {
    var cvs = ref.current;
    if (!cvs) return;
    var ctx = cvs.getContext('2d', { alpha: true });
    if (!ctx) return;

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches;
    if (reduce) return;

    var root = document.getElementById('app');
    var hero = document.getElementById('top');
    var raf = 0, running = false, w = 0, h = 0, dpr = 1, lastT = 0;
    var lowEnd = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
                 (navigator.deviceMemory && navigator.deviceMemory <= 4);
    var mobile = window.innerWidth <= 760 || lowEnd;

    // Pre-rendered glow sprites for zero-blur, zero-allocation additive rendering
    function makeSprite(size, stops) {
      var c = document.createElement('canvas');
      c.width = c.height = size;
      var g = c.getContext('2d');
      var r = size / 2;
      var gr = g.createRadialGradient(r, r, 0, r, r, r);
      for (var s = 0; s < stops.length; s++) gr.addColorStop(stops[s][0], stops[s][1]);
      g.fillStyle = gr;
      g.fillRect(0, 0, size, size);
      return c;
    }

    var flameSprite = makeSprite(80, [
      [0, 'rgba(255,255,255,0.92)'],
      [0.24, 'rgba(255,245,170,0.68)'],
      [0.54, 'rgba(255,198,24,0.28)'],
      [0.82, 'rgba(255,140,0,0.06)'],
      [1, 'rgba(255,120,0,0)']
    ]);
    var sparkSprite = makeSprite(24, [
      [0, 'rgba(255,255,255,1)'],
      [0.32, 'rgba(255,236,120,0.82)'],
      [0.68, 'rgba(255,180,0,0.22)'],
      [1, 'rgba(255,150,0,0)']
    ]);

    var wispCount = mobile ? 12 : 18;
    var sparkCount = mobile ? 10 : 18;
    var wisps = new Array(wispCount);
    var sparks = new Array(sparkCount);
    var bolts = [];
    var waves = [{ life: 0, active: false }, { life: 0, active: false }];

    function resetWisp(fp, randLife) {
      var side = Math.random() < 0.5 ? -1 : 1;
      var spread = 0.08 + Math.random() * 0.22;
      fp.x = 0.5 + side * spread * (0.45 + Math.random() * 0.65);
      fp.y = 0.44 + Math.random() * 0.5;
      fp.vx = side * (0.025 + Math.random() * 0.065);
      fp.vy = -(0.26 + Math.random() * 0.36);
      fp.rx = 0.075 + Math.random() * 0.09;
      fp.ry = 0.16 + Math.random() * 0.16;
      fp.phase = Math.random() * 6.283;
      fp.freq = 2.6 + Math.random() * 2.8;
      fp.life = randLife ? Math.random() : 0;
      fp.speed = 0.72 + Math.random() * 0.78;
      return fp;
    }

    function resetSpark(sp, randLife) {
      var angle = Math.random() * 6.283;
      var rad = 0.16 + Math.random() * 0.27;
      sp.x = 0.5 + Math.cos(angle) * rad * 0.85;
      sp.y = 0.54 + Math.sin(angle) * rad * 0.65;
      sp.vx = (Math.random() - 0.5) * 0.12;
      sp.vy = -(0.14 + Math.random() * 0.3);
      sp.size = 0.018 + Math.random() * 0.022;
      sp.star = !mobile && Math.random() < 0.28;
      sp.life = randLife ? Math.random() : 0;
      sp.speed = 0.55 + Math.random() * 0.75;
      return sp;
    }

    function makeBoltPath(x0, y0, x1, y1, jag) {
      var pts = [[x0, y0]], segs = 5;
      for (var i = 1; i < segs; i++) {
        var t = i / segs;
        pts.push([
          x0 + (x1 - x0) * t + (Math.random() - 0.5) * jag,
          y0 + (y1 - y0) * t + (Math.random() - 0.5) * jag
        ]);
      }
      pts.push([x1, y1]);
      return pts;
    }

    function spawnBolt() {
      var side = Math.random() < 0.5 ? -1 : 1;
      var sx = 0.5 + side * (0.12 + Math.random() * 0.15);
      var sy = 0.24 + Math.random() * 0.48;
      var ex = sx + side * (0.08 + Math.random() * 0.13);
      var ey = sy - (0.08 + Math.random() * 0.16);
      var main = makeBoltPath(sx, sy, ex, ey, 0.055);
      var mid = main[2];
      var fork = Math.random() < 0.65 ? makeBoltPath(mid[0], mid[1], mid[0] + side * 0.08, mid[1] - 0.06, 0.03) : null;
      bolts.push({ main: main, fork: fork, life: 1, decay: 4.2 + Math.random() * 2.5 });
    }

    function strokePoly(pts, width, color) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
      for (var k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0] * w, pts[k][1] * h);
      ctx.strokeStyle = color;
      ctx.lineWidth = width * dpr;
      ctx.stroke();
    }

    for (var i = 0; i < wispCount; i++) wisps[i] = resetWisp({}, true);
    for (var j = 0; j < sparkCount; j++) sparks[j] = resetSpark({}, true);

    function resize() {
      mobile = window.innerWidth <= 760 || lowEnd;
      dpr = mobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.25);
      var rect = cvs.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width * dpr));
      h = Math.max(1, Math.round(rect.height * dpr));
      if (cvs.width !== w || cvs.height !== h) {
        cvs.width = w;
        cvs.height = h;
      }
    }

    var boltTimer = 0.15, waveTimer = 0;

    function frame(now) {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      if (w < 2 || h < 2) resize();

      var dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016;
      lastT = now;

      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';

      // 1. Expanding golden-white energy waves (zero save/restore)
      waveTimer -= dt;
      if (waveTimer <= 0) {
        for (var wi = 0; wi < waves.length; wi++) {
          if (!waves[wi].active) { waves[wi].active = true; waves[wi].life = 0; break; }
        }
        waveTimer = 0.85;
      }
      ctx.strokeStyle = '#ffe878';
      for (var wj = 0; wj < waves.length; wj++) {
        var wv = waves[wj];
        if (!wv.active) continue;
        wv.life += dt * 0.85;
        if (wv.life >= 1) { wv.active = false; continue; }
        ctx.globalAlpha = Math.sin(wv.life * 3.1416) * 0.36;
        ctx.lineWidth = (2.2 - wv.life * 1.4) * dpr;
        var rx = (0.18 + wv.life * 0.32) * w;
        ctx.beginPath();
        ctx.ellipse(w * 0.5, h * 0.54, rx, rx * 1.18, 0, 0, 6.2832);
        ctx.stroke();
      }

      // 2. Organic rising plasma flame streams
      for (var fi = 0; fi < wispCount; fi++) {
        var fp = wisps[fi];
        fp.life += dt * fp.speed;
        if (fp.life >= 1) { resetWisp(fp, false); continue; }
        fp.phase += dt * fp.freq;
        fp.x += (fp.vx + Math.sin(fp.phase) * 0.09) * dt;
        fp.y += fp.vy * dt;
        var fa = Math.sin(fp.life * 3.1416);
        var scale = 1 - fp.life * 0.42;
        var dw = fp.rx * w * scale * 2;
        var dh = fp.ry * h * scale * 2;
        ctx.globalAlpha = fa * 0.5;
        ctx.drawImage(flameSprite, fp.x * w - dw * 0.5, fp.y * h - dh * 0.5, dw, dh);
      }

      // 3. Procedural branching lightning arcs
      boltTimer -= dt;
      if (boltTimer <= 0) {
        spawnBolt();
        boltTimer = (mobile ? 0.32 : 0.18) + Math.random() * 0.24;
      }
      if (bolts.length) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (var bi = bolts.length - 1; bi >= 0; bi--) {
          var b = bolts[bi];
          b.life -= dt * b.decay;
          if (b.life <= 0) { bolts.splice(bi, 1); continue; }
          ctx.globalAlpha = b.life * 0.55;
          strokePoly(b.main, 6, '#ffc818');
          if (b.fork) strokePoly(b.fork, 4, '#ffc818');
          ctx.globalAlpha = b.life;
          strokePoly(b.main, 2.1, '#ffffff');
          if (b.fork) strokePoly(b.fork, 1.4, '#ffffff');
        }
      }

      // 4. Floating sparks & 4-point star motes
      for (var si = 0; si < sparkCount; si++) {
        var sp = sparks[si];
        sp.life += dt * sp.speed;
        if (sp.life >= 1) { resetSpark(sp, false); continue; }
        sp.x += (sp.vx + Math.sin(sp.life * 8 + si) * 0.045) * dt;
        sp.y += sp.vy * dt;
        var sa = Math.sin(sp.life * 3.1416);
        var sz = sp.size * w;
        ctx.globalAlpha = sa * 0.88;
        ctx.drawImage(sparkSprite, sp.x * w - sz * 0.5, sp.y * h - sz * 0.5, sz, sz);
        if (sp.star && sa > 0.45) {
          var cx = sp.x * w, cy = sp.y * h, sr = sz * 0.42;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(cx, cy - sr);
          ctx.lineTo(cx + sr * 0.22, cy - sr * 0.22);
          ctx.lineTo(cx + sr, cy);
          ctx.lineTo(cx + sr * 0.22, cy + sr * 0.22);
          ctx.lineTo(cx, cy + sr);
          ctx.lineTo(cx - sr * 0.22, cy + sr * 0.22);
          ctx.lineTo(cx - sr, cy);
          ctx.lineTo(cx - sr * 0.22, cy - sr * 0.22);
          ctx.closePath();
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    function sync() {
      var active = root && root.classList.contains('on') && !(hero && hero.classList.contains('paused'));
      if (active && !running) {
        running = true;
        lastT = 0;
        resize();
        raf = requestAnimationFrame(frame);
      } else if (!active && running) {
        running = false;
        cancelAnimationFrame(raf);
        ctx.clearRect(0, 0, w, h);
      }
    }

    var mo = new MutationObserver(sync);
    if (root) mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    if (hero) mo.observe(hero, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', resize);
    sync();

    return function () {
      running = false;
      cancelAnimationFrame(raf);
      mo.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, []);

  return h('canvas', { ref: ref, className: 'aura-canvas', 'aria-hidden': true });
}

function App() {
  // --- state -------------------------------------------------
  var r = useState(false), ready = r[0], setReady = r[1],       // loader finished?
      th = useState(function () {
        try { return localStorage.getItem('ts-theme') === 'light' ? 'light' : 'dark'; }
        catch (e) { return 'dark'; }
      }),
      theme = th[0], setTheme = th[1];                          // 'dark' | 'light'

  var chipsRef = useInView();                                   // direct class toggle, no state

  // --- config with safe fallbacks ------------------------------
  // If a field is deleted or renamed in config.js the page keeps
  // working instead of crashing with a blank screen.
  var skills = DATA.skills || [],
      info = DATA.info || [],
      quals = DATA.quals || [],
      services = DATA.services || [],
      tape = DATA.tape || [],
      first = DATA.first || '',
      last = DATA.last || '',
      role = DATA.role || '',
      email = DATA.email || '',
      contacts = Array.isArray(DATA.contacts) ? DATA.contacts : [],
      pitch = DATA.pitch || '',
      statement = DATA.statement || '',
      about = DATA.about || '',
      contactTitle = DATA.contactTitle || 'Have a server that needs a *better* interface?',
      photo = (typeof PHOTO !== 'undefined' && PHOTO) ? PHOTO : '';

  // --- effect 1: lock scrolling while the loader is up ---------
  useEffect(function () {
    document.documentElement.style.overflow = ready ? '' : 'hidden';
    return function () { document.documentElement.style.overflow = ''; };
  }, [ready]);

  // --- effect 2: theme attribute + persistence -----------------
  useEffect(function () {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('ts-theme', theme); } catch (e) {}
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', theme === 'dark' ? '#07090f' : '#edf0f4');
  }, [theme]);

  // --- effect 3: scroll progress bar, nav state, hero parallax --
  useEffect(function () {
    var bar = document.getElementById('bar'),
        navEl = document.getElementById('nav'),
        nameEl = document.querySelector('.name'),
        photoEl = document.querySelector('.photo'),
        hero = document.getElementById('top'),
        d = document.documentElement,
        tick = false, rafResize = 0,
        scrollH = d.scrollHeight,
        heroH = hero ? hero.offsetHeight : 0,
        scrolled = false, lastY = -1, lastP = -1, lastW = window.innerWidth,
        ro = null;

    function upd() {
      tick = false;
      var y = window.pageYOffset || d.scrollTop || 0,
          max = scrollH - window.innerHeight,
          p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
      if (bar && p !== lastP) { lastP = p; bar.style.transform = 'scaleX(' + p + ')'; }
      var sc = y > 24;
      if (sc !== scrolled) { scrolled = sc; if (navEl) navEl.classList.toggle('scrolled', sc); }
      // Parallax is written straight to the two elements (instead of a
      // root CSS variable, which would restyle the whole document each
      // frame) and only while the hero is still on screen.
      if (y !== lastY) {
        lastY = y;
        if (y < heroH) {
          if (nameEl) nameEl.style.translate = '0 ' + (y * .22) + 'px';
          if (photoEl) photoEl.style.translate = '0 ' + (y * -.05) + 'px';
        }
      }
    }
    function onScroll() {
      if (!tick) { tick = true; requestAnimationFrame(upd); }
    }
    function measure() {
      scrollH = d.scrollHeight;
      if (hero) heroH = hero.offsetHeight;
    }
    function onResize() {
      var w = window.innerWidth;
      if (w !== lastW) { lastW = w; measure(); }
      onScroll();
    }
    function sync() { measure(); onScroll(); }

    upd();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    if (window.ResizeObserver) {
      // Keeps max scroll / hero height in sync when fonts load or the
      // viewport changes, without reading layout on every scroll frame.
      ro = new ResizeObserver(sync);
      ro.observe(document.body);
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(sync);
    return function () {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      if (ro) ro.disconnect();
      cancelAnimationFrame(rafResize);
    };
  }, []);

  // --- effect 4: pause offscreen CSS animations ----------------
  // Marquees, spinning stars and the rotating badge keep their exact
  // look while visible, but stop burning GPU/CPU when scrolled away.
  useEffect(function () {
    if (!('IntersectionObserver' in window)) return;
    var els = ['top', 'skills', 'contact']
      .map(function (id) { return document.getElementById(id); })
      .filter(Boolean);
    if (!els.length) return;
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        entries[i].target.classList.toggle('paused', !entries[i].isIntersecting);
      }
    }, { rootMargin: '120px 0px' });
    els.forEach(function (el) { io.observe(el); });
    return function () { io.disconnect(); };
  }, []);

  // --- effect 5: custom cursor, spotlight, portrait tilt -------
  // Desktop fine-pointer only (the cursor is display:none on touch).
  // The loop runs only while the cursor is actually moving/settling
  // instead of spinning forever, and CSS variables are written on the
  // consuming elements (not :root) so styles stay narrowly scoped.
  useEffect(function () {
    if (!window.matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    var dot = document.getElementById('cur'),
        ring = document.getElementById('cur-ring'),
        spotEl = document.querySelector('.spot'),
        photoEl = document.querySelector('.photo'),
        x = window.innerWidth / 2, y = window.innerHeight / 2,
        tx = x, ty = y, rx = x, ry = y,
        mx = x, my = y, moved = false,
        raf = 0, live = false, big = false;

    function frame() {
      raf = 0;
      if (moved) {
        moved = false;
        tx = mx; ty = my;
        if (spotEl) {
          spotEl.style.setProperty('--sx', tx + 'px');
          spotEl.style.setProperty('--sy', ty + 'px');
        }
        if (photoEl) {
          photoEl.style.setProperty('--px', ((tx / window.innerWidth - .5) * -18).toFixed(1) + 'px');
          photoEl.style.setProperty('--py', ((ty / window.innerHeight - .5) * -10).toFixed(1) + 'px');
        }
      }
      x += (tx - x) * .35;
      y += (ty - y) * .35;
      rx += (tx - rx) * .14;
      ry += (ty - ry) * .14;
      var settled = Math.abs(tx - x) < .05 && Math.abs(ty - y) < .05 &&
                    Math.abs(tx - rx) < .05 && Math.abs(ty - ry) < .05;
      if (settled) { x = tx; y = ty; rx = tx; ry = ty; }
      dot.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%)';
      ring.style.transform = 'translate3d(' + rx + 'px,' + ry + 'px,0) translate(-50%,-50%)';
      if (!settled) raf = requestAnimationFrame(frame);
    }
    function kick() { if (!raf) raf = requestAnimationFrame(frame); }

    function m(e) {
      mx = e.clientX;
      my = e.clientY;
      moved = true;
      // Reveal the custom cursor on first move, and grow it over
      // interactive elements (not the nav links).
      if (!live) {
        live = true;
        dot.classList.add('live');
        ring.classList.add('live');
      }
      var hit = e.target.closest && e.target.closest('button,a,.chip,.row');
      var on = !!hit && !hit.closest('nav');
      if (on !== big) {
        big = on;
        ring.classList.toggle('big', on);
        dot.classList.toggle('big', on);
      }
      kick();
    }
    function down() { ring.classList.add('down'); }
    function up() { ring.classList.remove('down'); }

    window.addEventListener('mousemove', m, { passive: true });
    window.addEventListener('mousedown', down);
    window.addEventListener('mouseup', up);
    return function () {
      window.removeEventListener('mousemove', m);
      window.removeEventListener('mousedown', down);
      window.removeEventListener('mouseup', up);
      cancelAnimationFrame(raf);
    };
  }, []);

  // --- effect 6: auto-fit the hero name ------------------------
  // Measures both hero lines and shrinks the font only if the text
  // would spill out of its safe width (handles longer names and
  // any screen size). Re-runs when the web font finishes loading.
  useEffect(function () {
    var alive = true, lastW = -1, raf = 0;

    function fit(force) {
      if (!alive) return;
      var vw = window.innerWidth;
      if (!force && vw === lastW) return;
      lastW = vw;
      var el = document.querySelector('.name');
      if (!el) return;
      el.style.fontSize = '';
      var hero = el.closest('.hero');
      if (!hero) return;
      var base = parseFloat(window.getComputedStyle(el).fontSize),
          narrow = vw <= 760,
          maxW = hero.clientWidth * (narrow ? .9 : (vw <= 980 ? .42 : .54)),
          widest = 0;
      el.querySelectorAll('.ln').forEach(function (ln) {
        widest = Math.max(widest, ln.offsetWidth);
      });
      if (widest > maxW) el.style.fontSize = (base * maxW / widest).toFixed(2) + 'px';
    }
    function onResize() {
      if (raf) return;
      raf = requestAnimationFrame(function () { raf = 0; fit(false); });
    }
    function fontsLoaded() { return document.fonts && document.fonts.status === 'loaded'; }

    fit(true);
    var t1 = setTimeout(function () { if (!fontsLoaded()) fit(true); }, 500),
        t2 = setTimeout(function () { if (!fontsLoaded()) fit(true); }, 1800);
    window.addEventListener('resize', onResize);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fit(true); });
    return function () {
      alive = false;
      clearTimeout(t1);
      clearTimeout(t2);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  // --- handlers ------------------------------------------------
  function toggleTheme() { setTheme(theme === 'dark' ? 'light' : 'dark'); }
  function onReady() { setReady(true); }

  // Tape text is duplicated so the marquee can loop seamlessly.
  var tapeTxt = tape.map(function (x, i) {
    return h('span', { key: i }, x, h('i', { 'aria-hidden': true }, '\u2726'));
  });

  // One skills marquee row, repeated so the loop is seamless.
  function mqRow(k) {
    var list = skills.concat(skills, skills, skills);
    return list.map(function (s, i) {
      return h('span', { className: 'mq-item', key: k + i },
        h('span', { className: 'mq-txt' }, s),
        h('i', { className: 'mq-star' }, '\u2726'));
    });
  }

  // Crisp 20px SVG icons for contact cards (mail + configurable social/contact types)
  function contactIcon(name) {
    var p = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
    switch ((name || 'mail').toLowerCase()) {
      case 'phone':
        return h('svg', p, h('path', { d: 'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z' }));
      case 'discord':
        return h('svg', p, h('path', { d: 'M9 12a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm6 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2z' }), h('path', { d: 'M7.5 7.5c3.5-1 5.5-1 9 0M7 16.5c3.5 1 6.5 1 10 0' }), h('path', { d: 'M15.5 17c0 1 1.5 3 2 3 1.5 0 2.833-1.667 3.5-3 .667-1.667.5-5.833-1.5-11.5-1.457-1.015-3-1.34-4.5-1.5l-1 2.5' }), h('path', { d: 'M8.5 17c0 1-1.356 3-1.832 3-1.429 0-2.698-1.667-3.333-3-.635-1.667-.476-5.833 1.428-11.5C6.151 4.485 7.545 4.16 9 4l1 2.5' }));
      case 'github':
        return h('svg', p, h('path', { d: 'M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22' }));
      case 'linkedin':
        return h('svg', p, h('path', { d: 'M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z' }), h('rect', { x: 2, y: 9, width: 4, height: 12 }), h('circle', { cx: 4, cy: 4, r: 2 }));
      case 'instagram':
        return h('svg', p, h('rect', { x: 2, y: 2, width: 20, height: 20, rx: 5, ry: 5 }), h('path', { d: 'M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z' }), h('line', { x1: 17.5, y1: 6.5, x2: 17.51, y2: 6.5 }));
      case 'x':
      case 'twitter':
        return h('svg', p, h('path', { d: 'M4 4l11.733 16h4.267l-11.733-16zM4 20l6.768-6.768M20 4l-6.768 6.768' }));
      case 'web':
      case 'website':
        return h('svg', p, h('circle', { cx: 12, cy: 12, r: 10 }), h('line', { x1: 2, y1: 12, x2: 22, y2: 12 }), h('path', { d: 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z' }));
      case 'location':
        return h('svg', p, h('path', { d: 'M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z' }), h('circle', { cx: 12, cy: 10, r: 3 }));
      default:
        return h('svg', p, h('rect', { x: 2, y: 4, width: 20, height: 16, rx: 3 }), h('path', { d: 'M22 7l-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7' }));
    }
  }

  // Skill logo + brand accent metadata (real full-color brand SVGs)
  function skillMeta(name) {
    var k = String(name || '').toLowerCase().trim();
    var p = { width: 28, height: 28, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true };
    if (k === 'html' || k === 'html5') {
      return {
        color: '#e34f26',
        tag: 'Markup',
        svg: h('svg', p,
          h('path', { d: 'M3 2l1.6 18L12 22l7.4-2L21 2H3z', fill: '#E34F26' }),
          h('path', { d: 'M12 3.5v17l6-1.6L19.4 3.5H12z', fill: '#EF652A' }),
          h('path', { d: 'M7 6.5h10l-.3 2.5H9.6l.3 2.5h6.5l-.6 5.8L12 18.4l-3.8-1.1-.3-3h2.3l.1 1.4 1.7.5 1.7-.5.2-2.2H7.6L7 6.5z', fill: '#fff' }))
      };
    }
    if (k === 'css' || k === 'css3') {
      return {
        color: '#2965f1',
        tag: 'Styling',
        svg: h('svg', p,
          h('path', { d: 'M3 2l1.6 18L12 22l7.4-2L21 2H3z', fill: '#1572B6' }),
          h('path', { d: 'M12 3.5v17l6-1.6L19.4 3.5H12z', fill: '#33A9DC' }),
          h('path', { d: 'M7 6.5h10l-.3 2.5H9.5l.2 2.4h6.7l-.6 5.9L12 18.4l-3.8-1.1-.3-3h2.3l.1 1.4 1.7.5 1.7-.5.2-2.2H7.6L7 6.5z', fill: '#fff' }))
      };
    }
    if (k === 'react' || k === 'reactjs') {
      return {
        color: '#61dafb',
        tag: 'UI Library',
        svg: h('svg', p,
          h('circle', { cx: 12, cy: 12, r: 2.2, fill: '#61DAFB' }),
          h('ellipse', { cx: 12, cy: 12, rx: 10, ry: 4, stroke: '#61DAFB', strokeWidth: 1.5 }),
          h('ellipse', { cx: 12, cy: 12, rx: 10, ry: 4, stroke: '#61DAFB', strokeWidth: 1.5, transform: 'rotate(60 12 12)' }),
          h('ellipse', { cx: 12, cy: 12, rx: 10, ry: 4, stroke: '#61DAFB', strokeWidth: 1.5, transform: 'rotate(120 12 12)' }))
      };
    }
    if (k === 'fxmanifest' || k === 'fivem') {
      return {
        color: '#ff5e3a',
        tag: 'FiveM',
        svg: h('svg', p,
          h('rect', { x: 2.5, y: 2.5, width: 19, height: 19, rx: 5, fill: '#F40552' }),
          h('path', { d: 'M6.5 16.5V7.5h5.2v1.9H8.7v1.7h2.6v1.9H8.7v3.5H6.5z', fill: '#fff' }),
          h('path', { d: 'M12.4 16.5l2.4-3.7-2.2-3.3h2.4l1.1 1.9 1.1-1.9h2.3l-2.2 3.3 2.4 3.7h-2.4l-1.2-2-1.2 2h-2.5z', fill: '#fff' }))
      };
    }
    if (k === 'lua') {
      return {
        color: '#4c7dff',
        tag: 'Scripting',
        svg: h('svg', p,
          h('circle', { cx: 11.5, cy: 12.5, r: 9.5, stroke: '#4C7DFF', strokeWidth: 1.2, strokeDasharray: '2.5 2.5' }),
          h('circle', { cx: 11.5, cy: 12.5, r: 7, fill: '#2C2D72' }),
          h('circle', { cx: 13.8, cy: 10.2, r: 2, fill: '#fff' }),
          h('circle', { cx: 19.2, cy: 4.8, r: 2.2, fill: '#4C7DFF' }))
      };
    }
    if (k === 'nui') {
      return {
        color: '#2be0c8',
        tag: 'Interface',
        svg: h('svg', p,
          h('rect', { x: 2, y: 3.5, width: 20, height: 17, rx: 3.5, fill: '#0F172A', stroke: '#2BE0C8', strokeWidth: 1.6 }),
          h('path', { d: 'M2 8.5h20', stroke: '#2BE0C8', strokeWidth: 1.4 }),
          h('circle', { cx: 5.5, cy: 6, r: 1, fill: '#FF5E7E' }),
          h('circle', { cx: 8.5, cy: 6, r: 1, fill: '#F5C400' }),
          h('circle', { cx: 11.5, cy: 6, r: 1, fill: '#2BE0C8' }),
          h('rect', { x: 5, y: 11, width: 5.5, height: 6.5, rx: 1.4, fill: '#2BE0C8' }),
          h('rect', { x: 12.5, y: 11, width: 6.5, height: 2.6, rx: 1.2, fill: 'rgba(43,224,200,.45)' }),
          h('rect', { x: 12.5, y: 15, width: 4.5, height: 2.5, rx: 1.2, fill: 'rgba(43,224,200,.25)' }))
      };
    }
    if (k === 'javascript' || k === 'js') {
      return {
        color: '#f7df1e',
        tag: 'Language',
        svg: h('svg', p,
          h('rect', { x: 2.5, y: 2.5, width: 19, height: 19, rx: 3.5, fill: '#F7DF1E' }),
          h('path', { d: 'M10.4 17.6c0 1.4-.8 2.1-2.1 2.1-.9 0-1.6-.4-2-1.1l1.4-.8c.2.4.5.6.9.6.5 0 .7-.2.7-.8v-4.8h1.7v4.8h-.6zm5.5 2.1c-1.5 0-2.5-.7-3-1.7l1.4-.8c.3.6.8 1 1.6 1 .7 0 1.1-.3 1.1-.8 0-.6-.4-.8-1.3-1.2l-.4-.2c-1.3-.5-2.1-1.2-2.1-2.6 0-1.3 1-2.3 2.6-2.3 1.1 0 2 .4 2.5 1.4l-1.4.9c-.3-.5-.6-.8-1.1-.8-.5 0-.8.3-.8.7 0 .5.3.7 1.1 1.1l.4.2c1.5.6 2.3 1.3 2.3 2.8 0 1.6-1.2 2.5-2.9 2.5z', fill: '#0A0D16' }))
      };
    }
    if (k === 'figma') {
      return {
        color: '#a259ff',
        tag: 'Design',
        svg: h('svg', p,
          h('path', { d: 'M9 3h3v6H9a3 3 0 0 1 0-6z', fill: '#F24E1E' }),
          h('path', { d: 'M12 3h3a3 3 0 0 1 0 6h-3V3z', fill: '#FF7262' }),
          h('path', { d: 'M9 9h3v6H9a3 3 0 0 1 0-6z', fill: '#A259FF' }),
          h('circle', { cx: 15, cy: 12, r: 3, fill: '#1ABCFE' }),
          h('path', { d: 'M9 15h3v3a3 3 0 0 1-3-3z', fill: '#0ACF83' }))
      };
    }
    if (k === 'python' || k === 'py') {
      return {
        color: '#3776ab',
        tag: 'Language',
        svg: h('svg', p,
          h('path', { d: 'M12 2.5c-3.2 0-3 1.4-3 2.8v2h6v1H6.8c-2 0-3.8 1.4-3.8 4s1.8 4 3.8 4h2v-2c0-1.6 1.2-3 3-3h4.2c1.4 0 2-1 2-2.4V5.3c0-1.4-1.3-2.8-3-2.8H12zm-1.4 1.6a.7.7 0 1 1 0 1.4.7.7 0 0 1 0-1.4z', fill: '#3776AB' }),
          h('path', { d: 'M12 21.5c3.2 0 3-1.4 3-2.8v-2H9v-1h8.2c2 0 3.8-1.4 3.8-4s-1.8-4-3.8-4h-2v2c0 1.6-1.2 3-3 3H7.8c-1.4 0-2 1-2 2.4v3.6c0 1.4 1.3 2.8 3 2.8H12zm1.4-1.6a.7.7 0 1 1 0-1.4.7.7 0 0 1 0 1.4z', fill: '#FFD43B' }))
      };
    }
    return {
      color: '#f5c400',
      tag: 'Skill',
      svg: h('svg', p,
        h('polyline', { points: '16 18 22 12 16 6', stroke: '#f5c400', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('polyline', { points: '8 6 2 12 8 18', stroke: '#f5c400', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    };
  }

  // Contact marquee: four copies = two identical halves for a seamless loop.
  var contactWords = (Array.isArray(DATA.contactMarquee) && DATA.contactMarquee.length)
        ? DATA.contactMarquee
        : ["Let's build something", 'Open for work', 'UI/UX Design'],
      contactRow = [];
  for (var c = 0; c < 4; c++) {
    contactWords.forEach(function (w, i) {
      contactRow.push(h('span', { className: 'cmq-item', key: c + '-' + i }, w, h('i', { 'aria-hidden': true }, '\u2726')));
    });
  }

  // All below-the-fold sections are static after mount. Memoizing them
  // means loader completion / theme switching only updates the nav and
  // hero, never re-rendering hundreds of section nodes.
  var sections = useMemo(function () {
    return [
      // about section: statement, copy, capabilities
      h('section', { key: 'about', id: 'about' },
        h(SecHead, { no: '01', name: 'About me', tag: 'Who I am' }),
        h('div', { className: 'about' },
          h(Words, { text: statement, cls: 'statement' }),
          h('p', { className: 'small about-copy' }, about)),
        h('div', { className: 'services' }, services.map(function (s, i) {
          return h(Reveal, { cls: 'service', key: i, tag: 'article', style: { '--d': (i * 110) + 'ms' } },
            h('div', { className: 'service-top' },
              h('span', { className: 'service-n mono' }, '(0' + (i + 1) + ')'),
              h('span', { className: 'service-ic', 'aria-hidden': true }, '\u2197')),
            h('h3', { className: 'disp' }, s.title),
            h('p', null, s.desc));
        }))),

      // qualifications section
      h('section', { key: 'quals', id: 'quals' },
        h(SecHead, { no: '02', name: 'Qualifications', tag: 'Background' }),
        h(Words, { text: 'Where I *learned* what I know.', cls: 'big disp sec-title' }),
        h('div', { className: 'quals' }, quals.map(function (q, i) {
          return h(Row, { q: q, key: i, i: i });
        }))),

      // skills section: cards with spotlight hover + dual marquee
      h('section', { key: 'skills', id: 'skills' },
        h(SecHead, {
          no: '03', name: 'Skills',
          tag: (skills.length < 10 ? '0' : '') + skills.length + ' core skills'
        }),
        h('div', { className: 'chips', ref: chipsRef },
          skills.map(function (s, i) {
            var meta = skillMeta(s);
            return h('div', { className: 'chip', key: i, style: { '--i': i, '--sc': meta.color }, onMouseMove: spot },
              h('span', { className: 'chip-wm', 'aria-hidden': true }, meta.svg),
              h('span', { className: 'chip-top' },
                h('span', { className: 'chip-n mono' }, (i < 9 ? '0' : '') + (i + 1)),
                h('span', { className: 'chip-logo', 'aria-hidden': true }, meta.svg)),
              h('span', { className: 'chip-bot' },
                h('span', { className: 'chip-name' }, s),
                h('span', { className: 'chip-tag mono' }, h('i', { 'aria-hidden': true }), meta.tag)));
          }),
          h('a', {
            className: 'chip chip-cta', href: '#contact', style: { '--i': skills.length }, onMouseMove: spot,
            onClick: function (e) { e.preventDefault(); go('contact'); }
          },
            h('span', { className: 'chip-top' },
              h('span', { className: 'chip-n', 'aria-hidden': true }, '\u2726'),
              h('span', { className: 'chip-ic', 'aria-hidden': true }, '\u2197')),
            h('span', { className: 'chip-name' }, "Let's build together"))),
        h('div', { className: 'skillmq disp', 'aria-hidden': true },
          h('div', { className: 'mq-row' }, mqRow('a')),
          h('div', { className: 'mq-row rev' }, mqRow('b')))),

      // contact section: accent panel with icon-led contact cards + marquee
      h('section', { key: 'contact', id: 'contact', className: 'contact' },
        h('div', { className: 'contact-deco disp', 'aria-hidden': true }, '\u2726'),
        h('div', { className: 'contact-head mono' },
          h('span', null, '04 / Contact'),
          h('span', { className: 'contact-status' }, h('i', { 'aria-hidden': true }), 'Available for work')),
        h(Words, { text: contactTitle, cls: 'big disp contact-title' }),
        h('div', { className: 'contact-list' },
          (function () {
            var items = [];
            if (email) {
              items.push({ label: 'Email', value: email, icon: 'mail' });
            }
            contacts.forEach(function (c) {
              if (c && c.value) items.push(c);
            });
            return items.map(function (c, i) {
              var isExt = c.href && /^https?:/i.test(c.href);
              var inner = [
                h('span', { key: 'ic', className: 'contact-item-ic', 'aria-hidden': true }, contactIcon(c.icon)),
                h('span', { key: 'meta', className: 'contact-item-meta' },
                  c.label ? h('span', { className: 'contact-item-lbl mono' }, c.label) : null,
                  h('span', { className: 'contact-item-val' }, c.value))
              ];
              if (!c.href) {
                return h('div', { key: i, className: 'contact-item' }, inner);
              }
              return h('a', {
                key: i,
                href: c.href,
                className: 'contact-item',
                target: isExt ? '_blank' : undefined,
                rel: isExt ? 'noopener noreferrer' : undefined
              }, inner);
            });
          })()),
        h('div', { className: 'contact-mq disp', 'aria-hidden': true },
          h('div', { className: 'cmq-row' }, contactRow))),

      // footer
      h('footer', { key: 'footer' },
        h('div', { className: 'foot-l' },
          h('span', { className: 'foot-logo disp' }, first + ' ' + last, h('i', { 'aria-hidden': true }, '\u2726')),
          h('span', { className: 'foot-t mono' }, '\u00A9 ' + new Date().getFullYear() + ' \u2014 ' + role)),
        h('div', { className: 'foot-r' },
          h('span', { className: 'foot-t mono' }, 'Designed & built with React'),
          h(Magnetic, { str: .35 },
            h('button', { className: 'totop', onClick: function () { go('top'); }, 'aria-label': 'Back to top' }, '\u2191'))))
    ];
  }, []);

  // --- markup --------------------------------------------------
  return h('div', { className: ready ? 'ready' : '', id: 'app' },

    // custom cursor (dot + trailing ring), loading overlay
    h('div', { className: 'cur', id: 'cur', 'aria-hidden': true }),
    h('div', { className: 'cur-ring', id: 'cur-ring', 'aria-hidden': true }),
    h(Loader, { out: ready, onDone: onReady }),

    // fixed navigation
    h('nav', { id: 'nav' },
      h('button', { className: 'logo', onClick: function () { go('top'); }, 'aria-label': (first + ' ' + last).trim() + ' \u2014 back to top' },
        first + ' ' + last, h('i', { 'aria-hidden': true }, '\u2726')),
      h('div', { className: 'nav-r' },
        h('div', { className: 'pill' },
          h('button', { onClick: function () { go('about'); } }, 'About'),
          h('button', { onClick: function () { go('quals'); } }, 'Qualifications'),
          h('button', { onClick: function () { go('skills'); } }, 'Skills'),
          h('button', { className: 'cta', onClick: function () { go('contact'); } }, 'Contact')),
        h('button', {
          className: 'theme-btn', onClick: toggleTheme,
          'aria-label': theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
          title: 'Toggle theme'
        }, h(ThemeIcon, { dark: theme === 'dark' })))),

    // hero: canvas fx, spotlight, name, portrait, tape, badge, info, aura toggle
    h('header', { className: 'hero', id: 'top' },
      h(HeroFx, { theme: theme, active: ready }),
      h('div', { className: 'spot' }),
      h('div', { className: 'hero-glow', 'aria-hidden': true }),
      h('div', { className: 'aura', 'aria-hidden': true }),
      h('div', { className: 'aura-fx', 'aria-hidden': true },
        h('img', { className: 'aura-silhouette', src: photo, alt: '', width: 900, height: 1009, draggable: false }),
        h(AuraCanvas)),
      h('div', { className: 'hero-inner' },
        h('div', { className: 'hero-copy' },
          h('div', { className: 'hero-tag mono' },
            h('i', { className: 'dot-pulse', 'aria-hidden': true }),
            h('b', null, 'Open for work'),
            h('span', { className: 'sep' }, '/'),
            h('span', { className: 'role' }, role)),
          h('h1', { className: 'name disp', 'aria-label': (first + ' ' + last).trim() },
            h('span', { className: 'name-line', 'aria-hidden': true }, h(Letters, { t: first })),
            h('span', { className: 'name-line out', 'aria-hidden': true },
              h(Letters, { t: last, off: first.length }),
              h('span', { className: 'name-star' }, '\u2726'))),
          h('p', { className: 'pitch' }, pitch)),
        h('div', { className: 'photo' },
          h('img', { src: photo, alt: (first + ' ' + last).trim() + ', portrait', width: 900, height: 1009, draggable: false }),
          h('div', { className: 'tape', 'aria-hidden': true }, h('div', null, tapeTxt, tapeTxt))),
        h('div', { className: 'badge', 'aria-hidden': true },
          h('svg', { viewBox: '0 0 120 120' },
            h('defs', null, h('path', { id: 'bc', d: 'M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0' })),
            h('text', { fill: 'currentColor' }, h('textPath', { href: '#bc' }, 'OPEN FOR WORK + FIVEM + NUI + '))),
          h('b', null, '\u2726')),
        h('div', { className: 'info' }, info.map(function (x, i) {
          return h('div', { key: i }, h('i', null, '+'), h(Scr, { t: x, go: ready }));
        })),
        h('div', { className: 'scrollcue mono', 'aria-hidden': true },
          h('span', { className: 'mouse' }, h('i')),
          'Scroll to explore'),
        h(AuraButton))),

    sections);
}

/* Mount the app into #root */
ReactDOM.createRoot(document.getElementById('root')).render(h(App));
