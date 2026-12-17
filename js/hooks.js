/* ============================================================
   Custom hooks
   ============================================================ */

/**
 * Shared scroll-reveal observer
 * ------------------------------------------------------------
 * Every reveal on the page shares ONE IntersectionObserver instead
 * of creating 15+ observers, and reveals are applied by toggling the
 * `in` class straight on the DOM node. That means scrolling never
 * triggers a React re-render: no reconciliation, no extra work on
 * the main thread while the page is moving.
 */
var __io = null,
    __ioCbs = null;

function __observeOnce(el, cb) {
  if (!('IntersectionObserver' in window)) {
    cb(el);
    return function () {};
  }
  if (!__io) {
    __ioCbs = new Map();
    __io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        var e = entries[i];
        if (!e.isIntersecting) continue;
        var fn = __ioCbs.get(e.target);
        if (fn) {
          __ioCbs.delete(e.target);
          __io.unobserve(e.target);
          fn(e.target);
        }
      }
    }, { threshold: .2 });
  }
  __ioCbs.set(el, cb);
  __io.observe(el);
  return function () {
    __ioCbs.delete(el);
    __io.unobserve(el);
  };
}

/**
 * useInView
 * Watches an element and adds the `in` class the first time it
 * scrolls into view. The observer disconnects after the first hit,
 * so reveals only play once.
 *
 * @returns {React.RefObject} ref to attach to the animated element
 */
function useInView() {
  var r = useRef(null);

  useEffect(function () {
    var el = r.current;
    if (!el) return;
    return __observeOnce(el, function (t) { t.classList.add('in'); });
  }, []);

  return r;
}
