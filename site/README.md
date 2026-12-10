# Orderly website

Static site (no build step): `index.html`, `terms.html`, `privacy.html`, `style.css`, `site.js`, `assets/`.

- **Invite button**: set `clientId` at the top of `site.js` (Discord Developer Portal > General Information > Application ID).
  While it is empty, the "Add to Discord" buttons open the support server.
- **Languages**: English (default) and Arabic with RTL; strings live in `site.js`.
- **Deploy (Cloudflare Pages)**: project root = `site/`, no build command, output directory = `/`.
