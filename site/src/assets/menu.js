/*
 * The menu on a narrow screen. Up to 720px wide the four links in the top bar
 * fold behind a button (`[data-menu]`); it opens them as a panel under the
 * bar, over a dimmed page. A tap outside it, Escape or a wider window closes
 * it again. Wider screens show the links and never see the button.
 */
(function () {
  function bar() {
    return document.querySelector('.top');
  }

  function setOpen(open) {
    var top = bar();
    var button = document.querySelector('[data-menu]');
    if (!top || !button) return;
    if (open) top.setAttribute('data-menu-open', '');
    else top.removeAttribute('data-menu-open');
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Close the menu' : 'Open the menu');
  }

  function isOpen() {
    var top = bar();
    return !!top && top.hasAttribute('data-menu-open');
  }

  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) return;
    if (target.closest('[data-menu]')) {
      setOpen(!isOpen());
      return;
    }
    // Anywhere but the panel itself: the dimmed page, the logo, a link.
    if (isOpen() && !target.closest('#site-nav')) setOpen(false);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !isOpen()) return;
    setOpen(false);
    var button = document.querySelector('[data-menu]');
    if (button) button.focus();
  });

  // A link to a part of this same page ("How it works" on the home page):
  // glide down to it, rather than jump, and close the menu on the way.
  document.addEventListener('click', function (e) {
    var target = e.target;
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var link = target && target.closest && target.closest('a[href^="#"]');
    var part = link && document.getElementById(link.getAttribute('href').slice(1));
    if (!part) return;
    e.preventDefault();
    setOpen(false);
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    part.scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
    if (location.hash !== link.getAttribute('href')) history.pushState(null, '', link.getAttribute('href'));
  });

  window.matchMedia('(min-width: 721px)').addEventListener('change', function (e) {
    if (e.matches) setOpen(false);
  });
})();
