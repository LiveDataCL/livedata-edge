# livedata-edge

Cloudflare Worker that acts as a multi-tenant edge router for the `livedata.cl` domain. It intercepts requests on `[slug].livedata.cl`, injects a per-tenant `/config.js` at the edge, and proxies all other requests to a shared Cloudflare Pages origin.

---

## What this Worker does

1. **Extracts the tenant slug** from the subdomain of the incoming request (e.g. `mae-studio` from `mae-studio.livedata.cl`).
2. **Intercepts `/config.js`** and returns a dynamically generated response that sets `CONFIG.TENANT_SLUG` to the subdomain slug. This response is never cached (`cache-control: no-store`) to prevent cross-tenant config leaks.
3. **Proxies all other requests** to the shared Cloudflare Pages origin (`PAGES_ORIGIN`), so a single Pages deployment serves every tenant.

The static HTML/JS panel (`livedata-control`) loads `config.js` via a relative path (`<script src="config.js">`). When served under `[slug].livedata.cl`, the Worker intercepts that request and returns the correct tenant config.

---

## The EXCLUDED list

```js
const EXCLUDED = ['api','www','salonmensf','email','mail','_domainkey','livedata',''];
```

Subdomains in this list bypass the Worker and pass straight through to their own origin. This is a safety valve for when the Worker route is expanded to a wildcard (`*.livedata.cl/*`) — it prevents the Worker from hijacking DNS entries that belong to other services (API, mail, legacy subdomains). While the route is still specific (e.g. `mae-studio.livedata.cl/*`), the check is harmless but future-proofs the code.

---

## How to add a new tenant

1. **Add a DNS record** in the Cloudflare dashboard for `livedata.cl`:
   - Type: `CNAME`
   - Name: `[slug]` (e.g. `mae-studio`)
   - Target: `livedata-control.pages.dev` (or the Pages custom domain)
   - Proxy status: **Proxied** (orange cloud)

2. **Add a Worker route** in the Cloudflare dashboard → Workers & Pages → `livedata-edge` → Settings → Triggers:
   - Pattern: `[slug].livedata.cl/*`
   - Zone: `livedata.cl`

   *Alternatively*, once multiple tenants are live, switch the route to `*.livedata.cl/*` (wildcard) and rely on the EXCLUDED list to protect existing subdomains.

---

## How to deploy

```bash
# Install Wrangler if you haven't already
npm install -g wrangler

# Log in to Cloudflare
wrangler login

# Deploy the Worker
wrangler deploy
```

Set the `PAGES_ORIGIN` environment variable in the Cloudflare dashboard (Workers & Pages → `livedata-edge` → Settings → Variables) to the real `.pages.dev` URL **before** adding any DNS routes.

---

## Environment variables

| Variable | Description |
|----------|-------------|
| `API_BASE` | URL of the BarberPilot API. Injected into `CONFIG.API_BASE` in every tenant's `config.js`. Default: `https://barberpilot-api-production.up.railway.app` |
| `PAGES_ORIGIN` | Base URL of the Cloudflare Pages deployment (e.g. `https://livedata-control.pages.dev`). All non-config requests are proxied here. **Must be set by the operator after creating the Pages project.** |

`PAGES_ORIGIN` is left as a placeholder in `wrangler.toml`. Replace it in the Cloudflare dashboard — do not commit the real value to source control.

---

## Rollback

Remove the Worker route for `[slug].livedata.cl/*` in the Cloudflare dashboard. The subdomain's DNS CNAME will then resolve directly to the Pages origin without the Worker in the path, restoring direct Pages serving. The Worker itself does not need to be deleted.
