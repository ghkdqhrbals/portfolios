export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const legacyPrefix = '/portfolios';

  const isLegacyPrefix =
    url.pathname === legacyPrefix || url.pathname.startsWith(`${legacyPrefix}/`);
  const targetPath = isLegacyPrefix
    ? url.pathname.slice(legacyPrefix.length) || '/'
    : url.pathname;

  // Check withdrawn URLs before Pages can serve a cached asset.
  const isRemovedPortfolio =
    targetPath === '/portfolio' ||
    targetPath.startsWith('/portfolio/') ||
    targetPath === '/assets/portfolio' ||
    targetPath.startsWith('/assets/portfolio/');
  const isHiddenPost = /^\/docs\/Java\/(?:55|56)(?:\/index\.html|\.html|\/)?$/.test(targetPath);
  if (isRemovedPortfolio || isHiddenPost) {
    return new Response('Not found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex',
      },
    });
  }

  if (!isLegacyPrefix) {
    return context.next();
  }

  const redirectedUrl = new URL(url.href);
  redirectedUrl.pathname = targetPath;
  return Response.redirect(redirectedUrl.toString(), 301);
}
