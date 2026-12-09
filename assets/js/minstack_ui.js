(function () {
  'use strict';

  function resolvePageAsset(source, pageUrl) {
    if (!source) return '';
    try {
      var page = new URL(pageUrl || window.location.pathname, window.location.origin);
      var directory = page.pathname.endsWith('/') ? page.pathname : page.pathname + '/';
      return new URL(source, window.location.origin + directory).href;
    } catch (_) { return source; }
  }
  function normalizeContentImages() {
    var pageUrl = window.location.pathname;
    document.querySelectorAll('.main-content img[src]').forEach(function (image) {
      var source = image.getAttribute('src') || '';
      if (source.indexOf('../') === 0 || source.indexOf('./') === 0) image.src = resolvePageAsset(source, pageUrl);
    });
  }
  function hideBrokenImage(image) {
    if (!image.matches('.main-content img')) return;
    image.hidden = true;
    image.style.setProperty('display', 'none', 'important');
  }
  document.addEventListener('error', function (event) {
    if (event.target instanceof HTMLImageElement) hideBrokenImage(event.target);
  }, true);

  document.addEventListener('DOMContentLoaded', function () {
    normalizeContentImages();
    document.querySelectorAll('.main-content img').forEach(function (image) {
      if (image.complete && image.naturalWidth === 0) hideBrokenImage(image);
    });
  });
})();
