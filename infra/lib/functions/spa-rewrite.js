/**
 * CloudFront Function (cloudfront-js-2.0) for the quiznow distribution's S3
 * default behavior, on viewer-request.
 *
 * The frontend is a single-page app, so every path that isn't a static file is
 * rewritten to `/`; the distribution's default root object then serves
 * index.html and the client-side router takes over. Ported unchanged from the
 * hand-made `redirect-to-index` function.
 */
async function handler(event) {
  var request = event.request
  var uri = request.uri

  // Redirect to index.html if not requesting a page resource
  if (
    !uri.startsWith('/assets') &&
    !uri.startsWith('/asset-manifest.json') &&
    !uri.startsWith('/media')
  ) {
    request.uri = '/'
  }

  return request
}
