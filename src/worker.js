// LiveData edge router
// Routes [slug].livedata.cl → Cloudflare Pages origin
// Injects per-tenant /config.js dynamically (never cached)

const EXCLUDED = ['api','www','salonmensf','email','mail','_domainkey','livedata',''];

export default {
  async fetch(request, env) {
    const url  = new URL(request.url);
    const slug = url.hostname.split('.')[0].toLowerCase();

    // Safety: excluded subdomains pass straight through to their real origin.
    // (Relevant once the route becomes wildcard; harmless while route is specific.)
    if (EXCLUDED.includes(slug)) {
      return fetch(request);
    }

    // Defense: only allow safe slug characters before interpolating into JS
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) {
      return new Response('Invalid tenant', { status: 400 });
    }

    // Dynamic per-tenant config.js — MUST never be cached (cross-tenant leak risk)
    if (url.pathname === '/config.js') {
      const body =
        `// Generated at edge for tenant: ${slug}\n` +
        `const CONFIG = {\n` +
        `  API_BASE: ${JSON.stringify(env.API_BASE)},\n` +
        `  TENANT_SLUG: ${JSON.stringify(slug)}\n` +
        `};\n`;
      return new Response(body, {
        headers: {
          'content-type': 'application/javascript; charset=utf-8',
          'cache-control': 'no-store',
        },
      });
    }

    // Proxy everything else to the Cloudflare Pages origin
    const originUrl = env.PAGES_ORIGIN + url.pathname + url.search;
    return fetch(new Request(originUrl, request));
  },
};
