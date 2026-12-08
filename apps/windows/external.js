// Runs in every page of the Windows app before the page's own scripts (WebView2 init script).
// Links and window.open calls to other sites go to the default browser through the bound
// __appOpenExternal function; pages of the app itself, blob: downloads and in-page links stay in the app.
(() => {
  const outside = (href) => {
    if (!href) return null;
    try {
      const u = new URL(href, location.href);
      return u.origin !== location.origin && /^(https?|mailto|tel):$/.test(u.protocol) ? u.href : null;
    } catch {
      return null;
    }
  };
  const onClick = (event) => {
    const a = event.target instanceof Element ? event.target.closest("a[href]") : null;
    const href = a && outside(a.getAttribute("href"));
    if (!href) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    window.__appOpenExternal(href);
  };
  addEventListener("click", onClick, true);
  addEventListener("auxclick", onClick, true);
  const open = window.open;
  window.open = function (u, ...rest) {
    const href = u == null ? null : outside(String(u));
    if (href) {
      window.__appOpenExternal(href);
      return null;
    }
    return open.call(window, u, ...rest);
  };
})();
