# Deepak Transport — Next.js

Road-freight / logistics website for **Deepak Transport** (Gurugram) with a live
OpenStreetMap distance & travel-time calculator, quote form, fleet, services,
"Why choose us" comparison, testimonials and a cookie/geolocation consent popup.

Built with **Next.js 14 (App Router)** + React. No paid API keys — the map uses
free OpenStreetMap tiles, **Nominatim** for geocoding and **OSRM** for routing.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:3000

Build for production:

```bash
npm run build
npm start
```

## Project structure

```
app/
  layout.js      Root layout, <head> fonts (Barlow / Barlow Condensed)
  page.js        The whole site (a single client component)
  globals.css    Resets, keyframes, focus + service-card hover
next.config.mjs
package.json
```

## Notes

- **Leaflet is loaded client-side.** Leaflet references `window` on import, so it
  is imported with `await import('leaflet')` inside a `useEffect` and its CSS is
  injected from the unpkg CDN at runtime. This avoids server-side-rendering
  errors. (Alternative: `next/dynamic` with `{ ssr: false }` around a Map
  component — done inline here to keep everything in one file.)
- **The map/calculator need internet.** Nominatim + OSRM are public demo servers;
  the first request can be slow and they are rate-limited — for production, use
  your own routing/geocoding provider (or self-host OSRM).
- **Geolocation** needs user permission and a secure context (localhost or HTTPS).
- **Theme color** — change the `ACCENT` constant at the top of `app/page.js` to
  re-skin the site (currently a soft red `#EC5A5A`).
- Inline styles from the original design are reused via a small `s('css…')`
  helper that converts a CSS string into a React style object.
- All contact details (phone, WhatsApp, email, address) are dummy placeholders —
  replace before going live. Hero and fleet images are labeled placeholders.
```
