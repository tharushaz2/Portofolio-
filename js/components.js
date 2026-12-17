/* ============================================================
   Reusable UI components
   ------------------------------------------------------------
   Every component is a plain function that returns React elements
   via the `h` alias (see react-globals.js).
   ============================================================ */

/**
 * Words
 * Splits a sentence into words and slides each one up when the
 * block enters the viewport (staggered by 40ms per word).
 * Wrap a word in *asterisks* to give it the accent highlight.
 *
 * @param {object} p
 * @param {string} p.text  sentence to animate
 * @param {string} [p.cls] extra CSS classes
 * @param {string} [p.tag] wrapper tag, defaults to <p>
 */
function Words(p) {
  var ref = useInView(),
      Tag = p.tag || 'p';

  return h(Tag, { ref: ref, className: 'words ' + (p.cls || '') },
    p.text.split(' ').map(function (w, i) {
      var hl = w.length > 2 && w.charAt(0) === '*' && w.charAt(w.length - 1) === '*',
          txt = hl ? w.slice(1, -1) : w;
      return h('span', { className: 'w', key: i },
        h('span', { className: hl ? 'hl' : '', style: { transitionDelay: i * 40 + 'ms' } }, txt + '\u00a0'));
    }));
}

/**
 * Reveal
 * Generic fade-and-rise wrapper that animates in once on scroll.
 * Use style={{ '--d': '120ms' }} to stagger siblings.
 */
function Reveal(p) {
  var ref = useInView();
  return h(p.tag || 'div', {
    ref: ref,
    className: (p.cls || '') + ' rv',
    style: p.style
  }, p.children);
}

/**
 * SecHead
 * Numbered section label with a line that draws itself in view.
 * e.g.  01 ——— About me ————————————— Who I am
 */
function SecHead(p) {
  var ref = useInView();
  return h('div', { ref: ref, className: 'sec-head mono' },
    h('span', { className: 'sec-no' }, p.no),
    h('span', { className: 'sec-name' }, p.name),
    h('i', { className: 'sec-line', 'aria-hidden': true }),
    h('span', { className: 'sec-tag' }, p.tag));
}

/**
 * Magnetic
 * Wraps a single inline child (button / link) and pulls it gently
 * toward the pointer while it is hovered. Writes transforms straight
 * to the DOM so React never re-renders on mouse move.
 *
 * @param {object} p
 * @param {number} [p.str] strength of the pull (0.25 default)
 * @param {string} [p.cls] extra class on the wrapper
 */
function Magnetic(p) {
  var ref = useRef(null),
      raf = useRef(0),
      pt = useRef(null);

  // Coalesce pointer events to one measurement + write per frame so
  // mousemove never thrashes layout.
  function move(e) {
    pt.current = [e.clientX, e.clientY];
    if (raf.current) return;
    raf.current = requestAnimationFrame(function () {
      raf.current = 0;
      var el = ref.current, q = pt.current;
      if (!el || !q) return;
      var r = el.getBoundingClientRect(),
          s = p.str || .25,
          x = (q[0] - (r.left + r.width / 2)) * s,
          y = (q[1] - (r.top + r.height / 2)) * s;
      el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
    });
  }
  function reset() {
    pt.current = null;
    if (raf.current) { cancelAnimationFrame(raf.current); raf.current = 0; }
    if (ref.current) ref.current.style.transform = '';
  }
  useEffect(function () {
    return function () { if (raf.current) cancelAnimationFrame(raf.current); };
  }, []);

  return h('span', {
    ref: ref,
    className: 'mag' + (p.cls ? ' ' + p.cls : ''),
    onMouseMove: move,
    onMouseLeave: reset
  }, p.children);
}

/**
 * Row
 * One qualification entry: index, year, title/place, note and arrow.
 * The row wipes in with a clip-path transition, then fills with the
 * accent colour from the bottom on hover.
 *
 * @param {object} p
 * @param {{year:string,title:string,place:string,note:string}} p.q
 * @param {number} p.i index within the list (used for numbering/stagger)
 */
function Row(p) {
  var ref = useInView(),
      q = p.q,
      i = p.i || 0;

  // The observer sits on the outer .row (never clipped); the inner .row-in
  // performs the clip-path wipe so it can never hide itself from the observer.
  return h('div', {
    ref: ref,
    className: 'row',
    style: { '--d': i * 90 + 'ms' }
  },
    h('div', { className: 'row-in' },
      h('span', { className: 'row-n mono' }, '0' + (i + 1)),
      h('div', { className: 'row-main' },
        h('span', { className: 'yr disp' }, q.year),
        h('h3', null, q.title),
        h('p', { className: 'pl' }, q.place)),
      h('p', { className: 'row-note' }, q.note),
      h('span', { className: 'row-ic', 'aria-hidden': true }, '\u2197')));
}

/**
 * Scr
 * "Decoding" text effect: characters scramble through random glyphs
 * and resolve into the final string. Runs only when `go` is true
 * (i.e. after the loader has finished).
 *
 * @param {object} p
 * @param {string} p.t   target text
 * @param {boolean} p.go start the animation
 * @returns {string} currently displayed text
 */
function Scr(p) {
  var s = useState(p.t),
      v = s[0],
      set = s[1];

  useEffect(function () {
    if (!p.go) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      set(p.t);
      return;
    }

    var C = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ01<>/+#', // random glyph pool
        f = 0,                                   // frame counter
        id,
        to = setTimeout(function () {
          id = setInterval(function () {
            f++;
            set(p.t.split('').map(function (c, i) {
              // keep spaces and already-resolved characters, scramble the rest
              return c === ' ' || i < p.t.length * f / 20 ? c : C[Math.floor(Math.random() * C.length)];
            }).join(''));

            if (f >= 20) {
              clearInterval(id);
              set(p.t);   // settle on the real text
            }
          }, 40);
        }, 750);

    // Cleanup if the component unmounts mid-animation
    return function () { clearTimeout(to); clearInterval(id); };
  }, [p.go]);

  return v;
}

/**
 * Loader
 * Full-screen intro overlay: brand top, label + huge counter bottom,
 * thin progress line. Slides up and away once `out` is true.
 *
 * The counter owns its own state so the ~20 loading ticks re-render
 * only this small overlay, never the whole page underneath it.
 *
 * @param {object} p
 * @param {boolean} p.out    dismiss the loader
 * @param {Function} p.onDone called once when the counter finishes
 */
function Loader(p) {
  var s = useState(0), n = s[0], setN = s[1];

  useEffect(function () {
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        v = 0, to = 0,
        id = setInterval(function () {
          v += reduce ? 100 : Math.ceil(Math.random() * 6 + 2);
          if (v >= 100) {
            v = 100;
            clearInterval(id);
            setN(100);
            to = setTimeout(function () { p.onDone(); }, reduce ? 0 : 420);
          } else {
            setN(v);
          }
        }, 42);
    return function () { clearInterval(id); clearTimeout(to); };
  }, []);

  var nn = n < 10 ? '0' + n : '' + n;
  return h('div', { className: 'loader' + (p.out ? ' out' : ''), 'aria-hidden': p.out },
    h('div', { className: 'loader-top' },
      h('span', { className: 'loader-brand disp' }, 'THARUSHA', h('i', null, '\u2726')),
      h('span', { className: 'loader-meta mono' }, 'Portfolio \u2014 2026')),
    h('div', { className: 'loader-ghost disp', 'aria-hidden': true }, 'FIVEM \u2726 NUI \u2726 WEB'),
    h('div', { className: 'loader-bot' },
      h('div', { className: 'loader-cap mono' },
        h('i', { className: 'dot-pulse' }),
        h('span', null, p.out ? 'Welcome' : 'Loading experience')),
      h('div', { className: 'loader-num' },
        h('b', { className: 'disp' }, nn),
        h('em', { className: 'mono' }, '%'))),
    h('div', { className: 'loader-bar' }, h('i', { style: { transform: 'scaleX(' + (n / 100) + ')' } })));
}

/**
 * ThemeIcon
 * Crisp sun / moon line icon for the theme toggle button.
 *
 * @param {object} p
 * @param {boolean} p.dark true when the page is in dark mode (shows a sun)
 */
function ThemeIcon(p) {
  var sky = { viewBox: '0 0 24 24', width: 17, height: 17, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (p.dark) {
    return h('svg', sky,
      h('circle', { cx: 12, cy: 12, r: 4 }),
      h('path', { d: 'M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6' }));
  }
  return h('svg', sky, h('path', { d: 'M20.5 14.6A8.6 8.6 0 1 1 9.4 3.5a6.8 6.8 0 0 0 11.1 11.1z' }));
}

/**
 * Letters
 * Renders a string as individual letter spans. The outer `.ch`
 * clips the letter and reacts to hover; the inner `.ch-i` slides up
 * with a staggered delay once the page is `.ready`.
 *
 * @param {object} p
 * @param {string} p.t      text to split
 * @param {number} [p.off] delay offset for staggered lines
 */
function Letters(p) {
  return h('span', { className: 'ln' },
    p.t.split('').map(function (c, i) {
      return h('span', { className: 'ch', key: i, style: { '--i': i + (p.off || 0) } },
        h('span', { className: 'ch-i' }, c));
    }));
}
