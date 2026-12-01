// Cloudflare Worker for gerakstudio.web.id.
// Static pages come from Workers Static Assets (./dist). Every path except /_astro/* reaches this
// code (see run_worker_first in wrangler.jsonc): /<name>.mp4 is streamed from the R2 bucket bound as
// MEDIA, so the video URLs that the R2 custom domain used to serve keep working unchanged, and
// everything else first gets a single canonical origin (https + apex host) before the static files.

const CANONICAL_HOST = 'gerakstudio.web.id';

const VIDEO_PATH = /^\/([\w.-]+\.mp4)$/;

export default {
  /**
   * @param {Request} request
   * @param {{ ASSETS: { fetch: typeof fetch }, MEDIA: any }} env
   */
  async fetch(request, env) {
    const url = new URL(request.url);

    // http:// and www. would otherwise serve the same page with a 200, which Search Console
    // reports as "Alternate page with proper canonical tag".
    const onSite = url.hostname === CANONICAL_HOST || url.hostname === `www.${CANONICAL_HOST}`;
    if (onSite && (url.protocol !== 'https:' || url.hostname !== CANONICAL_HOST)) {
      url.protocol = 'https:';
      url.hostname = CANONICAL_HOST;
      url.port = '';
      return Response.redirect(url.href, 301);
    }

    const match = url.pathname.match(VIDEO_PATH);
    if (match) return serveVideo(request, env.MEDIA, match[1]);
    return env.ASSETS.fetch(request);
  },
};

async function serveVideo(request, bucket, key) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  }

  if (request.method === 'HEAD') {
    const head = await bucket.head(key);
    if (!head) return new Response('Not Found', { status: 404 });
    return new Response(null, { headers: baseHeaders(head, head.size) });
  }

  let object;
  try {
    object = await bucket.get(key, { range: request.headers, onlyIf: request.headers });
  } catch {
    // R2 rejects ranges outside the object.
    const head = await bucket.head(key);
    return new Response('Range Not Satisfiable', {
      status: 416,
      headers: head ? { 'content-range': `bytes */${head.size}` } : {},
    });
  }
  if (object === null) return new Response('Not Found', { status: 404 });

  // Preconditions failed: R2 returns metadata without a body.
  if (!('body' in object)) {
    const status = request.headers.has('if-none-match') || request.headers.has('if-modified-since') ? 304 : 412;
    return new Response(null, { status, headers: baseHeaders(object, object.size) });
  }

  const size = object.size;
  const range = request.headers.has('range') ? object.range : undefined;
  if (!range) {
    return new Response(object.body, { status: 200, headers: baseHeaders(object, size) });
  }

  let start;
  let end;
  // R2 may include `suffix: undefined` on offset ranges, so test the value, not the key.
  if (range.suffix !== undefined) {
    start = Math.max(0, size - range.suffix);
    end = size - 1;
  } else {
    start = range.offset ?? 0;
    end = range.length !== undefined ? start + range.length - 1 : size - 1;
  }
  const headers = baseHeaders(object, end - start + 1);
  headers.set('content-range', `bytes ${start}-${end}/${size}`);
  return new Response(object.body, { status: 206, headers });
}

function baseHeaders(object, length) {
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has('content-type')) headers.set('content-type', 'video/mp4');
  headers.set('etag', object.httpEtag);
  headers.set('accept-ranges', 'bytes');
  headers.set('content-length', String(length));
  headers.set('cache-control', 'public, max-age=86400, stale-while-revalidate=604800');
  headers.set('x-content-type-options', 'nosniff');
  return headers;
}
