'use client';

import { useEffect, useRef, useState } from 'react';

/* ---------------------------------------------------------------------------
   Deepak Transport — Next.js (App Router) port of the original design.

   Notes on the map:
   - Leaflet touches `window` on import, so it is loaded with a dynamic
     import() inside useEffect (client only) rather than a top-level import.
   - Its CSS is loaded from the unpkg CDN in useEffect too, to avoid SSR issues.
   - Distance / travel-time use the free OSRM + Nominatim public servers
     (no API key). These need internet and can be slow on the first request.
--------------------------------------------------------------------------- */

const ACCENT = '#EC5A5A'; // change here (or wire to a theme) to re-skin the site
const HUB = [28.4595, 77.0266]; // Gurugram hub

// tiny helper: turn a CSS string into a React style object so the original
// inline styles can be reused verbatim.
function s(css) {
  const o = {};
  css.split(';').forEach((decl) => {
    const i = decl.indexOf(':');
    if (i < 0) return;
    let k = decl.slice(0, i).trim();
    const v = decl.slice(i + 1).trim();
    if (!k) return;
    if (!k.startsWith('--')) k = k.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    o[k] = v;
  });
  return o;
}

const VEHICLES = [
  { name: 'Tata Ace', cap: '750 kg', size: '7 ft', rate: 22 },
  { name: 'Pickup 1T', cap: '1 Ton', size: '8 ft', rate: 28 },
  { name: 'Eicher 14ft', cap: '4 Ton', size: '14 ft', rate: 42 },
  { name: 'Container 20', cap: '9 Ton', size: '20 ft', rate: 58 },
  { name: 'Container 32', cap: '15 Ton', size: '32 ft', rate: 74 },
  { name: 'Trailer', cap: '25 Ton', size: '40 ft', rate: 95 },
];

const STATS = [
  { value: '15+', label: 'Years running' },
  { value: '500+', label: 'Trucks in network' },
  { value: '200+', label: 'Cities served' },
  { value: '24/7', label: 'Dispatch desk' },
];

const SERVICES = [
  { icon: '🚛', title: 'Full Truck Load', desc: 'Dedicated FTL vehicles for large consignments — direct point-to-point, no transshipment.' },
  { icon: '📦', title: 'Part Load (PTL)', desc: 'Share truck space and pay only for what you move. Ideal for small and mid-size loads.' },
  { icon: '🏭', title: 'Warehousing', desc: 'Short and long-term storage at our Gurugram facility with inventory handling.' },
  { icon: '🚚', title: 'Packers & Movers', desc: 'Home and office relocation with professional packing, loading and insurance.' },
  { icon: '🚢', title: 'Container Transport', desc: '20ft & 32ft container movement for bulk cargo and industrial goods.' },
  { icon: '⚡', title: 'Express Delivery', desc: 'Time-critical shipments with priority routing and live status updates.' },
];

const COMPARE = [
  'Book trucks in 30 minutes',
  'All truck types — Ace to 32-ft trailer',
  'Delivery across India',
  "Market's best price, no hidden charges",
  '24/7 dispatch support',
];

const FLEET = [
  { name: 'Tata Ace', cap: '750 kg', size: '7 ft body' },
  { name: 'Eicher 14 ft', cap: '4 Ton', size: '14 ft body' },
  { name: 'Container 20 ft', cap: '9 Ton', size: '20 ft' },
  { name: 'Container 32 ft', cap: '15 Ton', size: '32 ft' },
  { name: 'Multi-Axle Trailer', cap: '25 Ton', size: '40 ft' },
  { name: 'Refrigerated Van', cap: '3 Ton', size: 'Reefer' },
];

const TESTIMONIALS = [
  { quote: 'Booked a 32-ft container to Ahmedabad and it was picked up within the hour. Live tracking meant I never had to call and chase the driver. Rates were the best I got all week.', name: 'Rajesh Khurana', role: 'Purchase Head, Steelmart Industries', initials: 'RK' },
  { quote: 'We move part-loads to Jaipur almost daily. Deepak Transport has become our default — on-time, transparent pricing and a dispatch team that actually answers the phone at 2 AM.', name: 'Anita Verma', role: 'Ops Manager, FreshFarm Exports', initials: 'AV' },
  { quote: 'Shifted our whole warehouse from Manesar to Gurugram. Professional packing, zero damage, and the quote matched the final bill to the rupee. Highly recommend.', name: 'Mohammed Irfan', role: 'Founder, Craftline Furniture', initials: 'MI' },
];

const NAV = [
  ['#calculator', 'Distance Guide'],
  ['#services', 'Services'],
  ['#why', 'Why Us'],
  ['#fleet', 'Fleet'],
  ['#reviews', 'Reviews'],
  ['#contact', 'Contact'],
];

function fmtDuration(mins) {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default function Home() {
  const [fromText, setFromText] = useState('Gurugram, Haryana');
  const [toText, setToText] = useState('Jaipur, Rajasthan');
  const [vehicle, setVehicle] = useState(2);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState(null);
  const [showCookie, setShowCookie] = useState(false);

  const [quote, setQuote] = useState({ name: '', phone: '', from: '', to: '', msg: '' });
  const [quoteSent, setQuoteSent] = useState(false);

  const mapDivRef = useRef(null);
  const LRef = useRef(null);
  const mapRef = useRef(null);
  const routeLayerRef = useRef(null);
  const markerLayerRef = useRef(null);
  const hereMarkerRef = useRef(null);

  // ---- map + cookie bootstrap -------------------------------------------
  useEffect(() => {
    let cancelled = false;

    // load leaflet css (once)
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled) return;
      LRef.current = L;
      if (!mapRef.current && mapDivRef.current) {
        const map = L.map(mapDivRef.current, { scrollWheelZoom: false, zoomControl: true }).setView(HUB, 9);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '© OpenStreetMap',
        }).addTo(map);
        L.marker(HUB, { icon: pinIcon(L, '#1F9D57') })
          .addTo(map)
          .bindPopup('Deepak Transport · Gurugram Hub');
        mapRef.current = map;
        setTimeout(() => mapRef.current && mapRef.current.invalidateSize(), 300);
      }

      // cookie / location consent
      let consent = null;
      try { consent = localStorage.getItem('dt_cookie_consent'); } catch (e) {}
      if (!consent) setShowCookie(true);
      else if (consent === 'accepted') captureLocation();
    })();

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pinIcon(L, color) {
    return L.divIcon({
      className: '',
      iconSize: [24, 24],
      iconAnchor: [12, 24],
      popupAnchor: [0, -22],
      html: `<div style="width:22px;height:22px;background:${color};border:3px solid #fff;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 6px rgba(0,0,0,.45)"></div>`,
    });
  }

  async function geocode(q) {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`,
      { headers: { 'Accept-Language': 'en' } }
    );
    const d = await r.json();
    if (!d || !d.length) throw new Error(`Could not find "${q}"`);
    return { lat: +d[0].lat, lon: +d[0].lon, name: d[0].display_name };
  }

  async function calculate() {
    if (!fromText.trim() || !toText.trim()) {
      setErrorMsg('Please enter both pickup and drop locations.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    setResult(null);
    try {
      const a = await geocode(fromText);
      const b = await geocode(toText);
      const rr = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson`
      );
      const rd = await rr.json();
      if (!rd.routes || !rd.routes.length) throw new Error('No road route found between these locations.');
      const rt = rd.routes[0];
      const km = rt.distance / 1000;
      const rate = VEHICLES[vehicle].rate;

      // show numbers first so a map error can never hide the result
      setResult({ km, mins: rt.duration / 60, fare: Math.round(km * rate), vehicle: VEHICLES[vehicle].name });
      setLoading(false);

      // draw route — non-fatal
      try {
        const L = LRef.current;
        const map = mapRef.current;
        if (L && map) {
          map.invalidateSize();
          if (routeLayerRef.current) map.removeLayer(routeLayerRef.current);
          if (markerLayerRef.current) map.removeLayer(markerLayerRef.current);
          const latlngs = rt.geometry.coordinates.map((c) => [c[1], c[0]]);
          routeLayerRef.current = L.polyline(latlngs, { color: ACCENT, weight: 5, opacity: 0.85 }).addTo(map);
          markerLayerRef.current = L.layerGroup([
            L.marker([a.lat, a.lon]).bindPopup('From: ' + a.name),
            L.marker([b.lat, b.lon], { icon: pinIcon(L, '#1F9D57') }).bindPopup('To: ' + b.name),
          ]).addTo(map);
          map.fitBounds(routeLayerRef.current.getBounds(), { padding: [40, 40] });
        }
      } catch (mapErr) { /* result still shown; map draw skipped */ }
    } catch (e) {
      setLoading(false);
      setErrorMsg(e.message || 'Something went wrong. Try more specific place names.');
    }
  }

  function captureLocation() {
    if (!navigator.geolocation) {
      setErrorMsg('Geolocation not supported by your browser.');
      return;
    }
    setErrorMsg('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        try {
          const r = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}`,
            { headers: { 'Accept-Language': 'en' } }
          );
          const d = await r.json();
          setFromText(d.display_name || `${lat.toFixed(4)}, ${lon.toFixed(4)}`);
        } catch (e) {
          setFromText(`${lat.toFixed(4)}, ${lon.toFixed(4)}`);
        }
        const L = LRef.current;
        const map = mapRef.current;
        if (L && map) {
          map.setView([lat, lon], 11);
          if (hereMarkerRef.current) map.removeLayer(hereMarkerRef.current);
          hereMarkerRef.current = L.circleMarker([lat, lon], {
            radius: 8, color: '#fff', weight: 2, fillColor: ACCENT, fillOpacity: 1,
          }).addTo(map).bindPopup('You are here');
        }
      },
      () => {}
    );
  }

  function acceptCookies() {
    try { localStorage.setItem('dt_cookie_consent', 'accepted'); } catch (e) {}
    setShowCookie(false);
    captureLocation();
  }
  function declineCookies() {
    try { localStorage.setItem('dt_cookie_consent', 'declined'); } catch (e) {}
    setShowCookie(false);
  }

  function submitQuote(e) {
    e.preventDefault();
    if (!quote.name.trim() || !quote.phone.trim()) return;
    setQuoteSent(true);
  }

  const rootStyle = {
    '--accent': ACCENT,
    fontFamily: "'Barlow', system-ui, sans-serif",
    color: '#0A1B33',
    background: '#ffffff',
  };

  return (
    <div style={rootStyle}>
      {/* TOP BAR */}
      <div style={s('background:#06101f;color:#c8d3e6;font-size:13px;font-weight:500')}>
        <div className="topbar-container" style={s('max-width:1180px;margin:0 auto;padding:8px 24px')}>
          <div className="topbar-left" style={s('display:flex;gap:20px;align-items:center;flex-wrap:wrap')}>
            <span style={s('display:flex;gap:7px;align-items:center')}>📍 Sector 34, Gurugram, Haryana 122001</span>
            <span style={s('display:flex;gap:7px;align-items:center;color:#8ea3c4')}>Mon–Sat 8:00–20:00 · 24/7 Dispatch</span>
          </div>
          <div className="topbar-right" style={s('display:flex;gap:16px;align-items:center')}>
            <a href="tel:+911244567890" style={s('color:#fff;text-decoration:none;font-weight:600')}>☎ +91 124 456 7890</a>
            <a href="https://wa.me/919812345678" target="_blank" rel="noreferrer" style={s('color:#0A1B33;text-decoration:none;font-weight:700;background:#25D366;padding:4px 12px;border-radius:4px;display:flex;gap:6px;align-items:center')}>WhatsApp</a>
          </div>
        </div>
      </div>

      {/* hazard stripe */}
      <div style={s('height:6px;background:repeating-linear-gradient(-45deg,var(--accent,#EC5A5A) 0 14px,#06101f 14px 28px)')} />

      {/* HEADER */}
      <header style={s('position:sticky;top:0;z-index:1000;background:#0A1B33;border-bottom:1px solid rgba(255,255,255,.08)')}>
        <div style={s('max-width:1180px;margin:0 auto;padding:14px 24px;display:flex;align-items:center;justify-content:space-between;gap:24px')}}>
          <style>{`
            @media (max-width: 768px) {
              header { padding: 12px 16px !important; }
              .logo-text { display: none; }
            }
          `}</style>
          <a href="#home" style={s('display:flex;align-items:center;gap:12px;text-decoration:none')}>
            <div style={s("width:44px;height:44px;background:var(--accent,#EC5A5A);border-radius:6px;display:flex;align-items:center;justify-content:center;font-family:'Barlow Condensed';font-weight:800;font-size:26px;color:#fff;transform:skewX(-6deg)")}>DT</div>
            <div style={s('line-height:1')}>
              <div style={s("font-family:'Barlow Condensed';font-weight:800;font-size:24px;letter-spacing:.02em;color:#fff;text-transform:uppercase")}>Deepak Transport</div>
            </div>
          </a>
          <nav className="header-nav" style={s('display:flex;gap:26px;align-items:center')}>
            {NAV.map(([href, label]) => (
              <a key={href} href={href} style={s('color:#c8d3e6;text-decoration:none;font-weight:600;font-size:15px')}>{label}</a>
            ))}
            <a href="#quote" style={s('background:var(--accent,#EC5A5A);color:#fff;text-decoration:none;font-weight:700;font-size:15px;padding:10px 20px;border-radius:5px')}>Get a Quote</a>
          </nav>
        </div>
      </header>

      {/* HERO */}
      <section id="home" style={s('position:relative;background:#0A1B33;color:#fff;overflow:hidden')}>
        <div style={s('position:absolute;inset:0;background:repeating-linear-gradient(135deg,#0d233f 0,#0d233f 22px,#0a1c33 22px,#0a1c33 44px);opacity:.5')} />
        <div style={s('position:absolute;top:-80px;right:-60px;width:420px;height:420px;background:radial-gradient(circle,var(--accent,#EC5A5A) 0%,transparent 70%);opacity:.22')} />
        <div className="hero-grid" style={s('position:relative;max-width:1180px;margin:0 auto;padding:78px 24px 70px;display:grid;grid-template-columns:1.15fr .85fr;gap:48px;align-items:center')}>
          <div style={s('animation:dt-rise .6s ease both')}>
            <h1 style={s("font-family:'Barlow Condensed';font-weight:800;font-size:64px;line-height:.98;letter-spacing:.005em;margin:0 0 20px;text-transform:uppercase")}>
              Moving India&apos;s<br />freight, <span style={s('color:var(--accent,#EC5A5A)')}>on time.</span>
            </h1>
            <p style={s('font-size:19px;line-height:1.5;color:#b7c4da;max-width:520px;margin:0 0 32px')}>
              From a single Tata Ace to 32-ft multi-axle containers, Deepak Transport keeps your cargo moving across India from our Gurugram hub. With a 500+ vehicle network, real-time route planning and a 24/7 dispatch desk, we deliver full-truckload, part-load and container freight safely, on schedule and at a fair price — every single trip.
            </p>
            <div className="hero-actions" style={s('display:flex;gap:14px;flex-wrap:wrap')}>
              <a href="#calculator" style={s('background:var(--accent,#EC5A5A);color:#fff;text-decoration:none;font-weight:700;font-size:16px;padding:15px 28px;border-radius:6px;display:flex;align-items:center;gap:9px')}>Calculate Distance →</a>
              <a href="#quote" style={s('background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2);color:#fff;text-decoration:none;font-weight:700;font-size:16px;padding:15px 28px;border-radius:6px')}>Request a Quote</a>
            </div>
          </div>
          <div style={s('position:relative')}>
            <div style={s('aspect-ratio:4/3;border-radius:10px;background:repeating-linear-gradient(45deg,#13294a 0 16px,#102542 16px 32px);border:1px solid rgba(255,255,255,.12);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;overflow:hidden')}>
              <div style={s('position:relative;font-family:ui-monospace,monospace;font-size:13px;color:#6f86ab;text-align:center;padding:16px')}>🚚<br />[ hero image: fleet truck on highway ]</div>
            </div>
            <div style={s('position:absolute;bottom:-22px;left:-22px;background:var(--accent,#EC5A5A);color:#fff;padding:16px 22px;border-radius:8px;box-shadow:0 12px 30px rgba(0,0,0,.35)')}>
              <div style={s("font-family:'Barlow Condensed';font-weight:800;font-size:34px;line-height:1")}>99.4%</div>
              <div style={s('font-size:12px;letter-spacing:.06em;opacity:.9;text-transform:uppercase')}>On-time delivery</div>
            </div>
          </div>
        </div>
      </section>

      {/* STATS */}
      <section style={s('background:var(--accent,#EC5A5A)')}}>
        <div style={s('max-width:1180px;margin:0 auto;padding:0 24px;display:grid;grid-template-columns:repeat(4,1fr)')}}
          className="stats-grid">
          <style>{`
            @media (max-width: 768px) {
              .stats-grid { grid-template-columns: repeat(2, 1fr) !important; }
            }
            @media (max-width: 480px) {
              .stats-grid { grid-template-columns: 1fr !important; }
            }
          `}</style>
          {STATS.map((st) => (
            <div key={st.label} style={s('padding:26px 18px;text-align:center;border-right:1px solid rgba(255,255,255,.18)')}>
              <div style={s("font-family:'Barlow Condensed';font-weight:800;font-size:40px;color:#fff;line-height:1")}>{st.value}</div>
              <div style={s('font-size:13px;letter-spacing:.08em;color:rgba(255,255,255,.85);text-transform:uppercase;font-weight:600;margin-top:4px')}>{st.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* CALCULATOR */}
      <section id="calculator" style={s('background:#F4F6FA;padding:70px 0')}>
        <div style={s('max-width:1180px;margin:0 auto;padding:0 24px')}>
          <div style={s('text-align:center;margin-bottom:40px')}>
            <div style={s('color:var(--accent,#EC5A5A);font-weight:700;letter-spacing:.14em;font-size:13px;text-transform:uppercase;margin-bottom:8px')}>Route Planner</div>
            <h2 style={s("font-family:'Barlow Condensed';font-weight:800;font-size:46px;margin:0;color:#0A1B33;text-transform:uppercase;line-height:1")}>Distance &amp; Travel-Time Calculator</h2>
            <p style={s('color:#5A6B82;font-size:17px;margin:12px 0 0')}>Enter pickup and drop locations to see road distance, estimated drive time and an indicative fare.</p>
          </div>

          <div className="responsive-calc-grid" style={s('display:grid;grid-template-columns:400px 1fr;gap:26px;align-items:stretch')}>
            {/* controls */}
            <div style={s('background:#fff;border:1px solid #E2E8F2;border-radius:12px;padding:24px;display:flex;flex-direction:column;gap:16px;box-shadow:0 2px 10px rgba(10,27,51,.05)')}>
              <div style={s('position:relative;display:flex;flex-direction:column;gap:12px')}>
                <div style={s('position:absolute;left:19px;top:38px;bottom:38px;width:0;border-left:2px dotted #b8c2d4;z-index:0')} />
                <div style={s('position:relative;z-index:1;display:flex;align-items:center;gap:12px;background:#F4F6FA;border:1px solid #E2E8F2;border-radius:10px;padding:8px 12px')}>
                  <div style={s('width:32px;height:32px;flex:none;border-radius:7px;background:#1F9D57;color:#fff;display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:700')}>↑</div>
                  <input value={fromText} onChange={(e) => setFromText(e.target.value)} placeholder="Enter your loading city" style={s("flex:1;border:none;background:transparent;font-size:16px;font-family:'Barlow';color:#0A1B33;padding:6px 0")} />
                  <button onClick={captureLocation} title="Use my location" style={s('border:none;background:transparent;cursor:pointer;font-size:18px;padding:4px;line-height:1')}>📍</button>
                </div>
                <div style={s('position:relative;z-index:1;display:flex;align-items:center;gap:12px;background:#F4F6FA;border:1px solid #E2E8F2;border-radius:10px;padding:8px 12px')}>
                  <div style={s('width:32px;height:32px;flex:none;border-radius:7px;background:var(--accent,#EC5A5A);color:#fff;display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:700')}>↓</div>
                  <input value={toText} onChange={(e) => setToText(e.target.value)} placeholder="Enter your unloading city" style={s("flex:1;border:none;background:transparent;font-size:16px;font-family:'Barlow';color:#0A1B33;padding:6px 0")} />
                </div>
              </div>

              <div>
                <label style={s('display:block;font-weight:700;font-size:13px;color:#0A1B33;margin-bottom:8px;text-transform:uppercase;letter-spacing:.04em')}>Vehicle Type</label>
                <div className="vehicle-buttons" style={s('display:flex;flex-wrap:wrap;gap:8px')}>
                  {VEHICLES.map((v, i) => (
                    <button
                      key={v.name}
                      onClick={() => setVehicle(i)}
                      style={s(
                        i === vehicle
                          ? "border:1.5px solid var(--accent,#EC5A5A);background:var(--accent,#EC5A5A);color:#fff;font-weight:700;font-size:13px;padding:8px 12px;border-radius:20px;cursor:pointer;font-family:'Barlow'"
                          : "border:1.5px solid #cfd8e6;background:#fff;color:#0A1B33;font-weight:600;font-size:13px;padding:8px 12px;border-radius:20px;cursor:pointer;font-family:'Barlow'"
                      )}
                    >
                      {v.name}
                    </button>
                  ))}
                </div>
              </div>

              <button onClick={calculate} style={s("background:var(--accent,#EC5A5A);color:#fff;border:none;font-weight:700;font-size:16px;padding:14px;border-radius:6px;cursor:pointer;font-family:'Barlow';display:flex;align-items:center;justify-content:center;gap:10px")}>
                {loading && <span style={s('width:16px;height:16px;border:2px solid rgba(255,255,255,.4);border-top-color:#fff;border-radius:50%;display:inline-block;animation:dt-spin .7s linear infinite')} />}
                {loading ? 'Calculating…' : 'Calculate Route'}
              </button>

              {errorMsg && (
                <div style={s('background:#fdecec;border:1px solid #f5c2c2;color:#b52a2a;padding:10px 12px;border-radius:6px;font-size:14px;font-weight:500')}>{errorMsg}</div>
              )}

              {result && (
                <div style={s('border-top:2px dashed #E2E8F2;padding-top:16px;display:flex;flex-direction:column;gap:12px;animation:dt-rise .4s ease both')}>
                  <div style={s('display:grid;grid-template-columns:1fr 1fr;gap:10px')}>
                    <div style={s('background:#F4F6FA;border-radius:8px;padding:14px')}>
                      <div style={s('font-size:12px;color:#7688a0;text-transform:uppercase;letter-spacing:.06em;font-weight:700')}>Distance</div>
                      <div style={s("font-family:'Barlow Condensed';font-weight:800;font-size:32px;color:#0A1B33;line-height:1.1")}>{result.km.toFixed(1)} <span style={s('font-size:16px;color:#5A6B82')}>km</span></div>
                    </div>
                    <div style={s('background:#F4F6FA;border-radius:8px;padding:14px')}>
                      <div style={s('font-size:12px;color:#7688a0;text-transform:uppercase;letter-spacing:.06em;font-weight:700')}>Drive time</div>
                      <div style={s("font-family:'Barlow Condensed';font-weight:800;font-size:32px;color:#0A1B33;line-height:1.1")}>{fmtDuration(result.mins)}</div>
                    </div>
                  </div>
                  <div style={s('background:var(--accent,#EC5A5A);border-radius:8px;padding:14px;color:#fff;display:flex;justify-content:space-between;align-items:center')}>
                    <div>
                      <div style={s('font-size:12px;opacity:.85;text-transform:uppercase;letter-spacing:.06em;font-weight:700')}>Indicative fare · {result.vehicle}</div>
                      <div style={s("font-family:'Barlow Condensed';font-weight:800;font-size:30px;line-height:1.1")}>₹{result.fare.toLocaleString('en-IN')}</div>
                    </div>
                    <a href="#quote" style={s('background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.35);color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:9px 15px;border-radius:6px')}>Book this →</a>
                  </div>
                  <div style={s('font-size:11.5px;color:#7688a0;line-height:1.4')}>Estimate excludes tolls, loading/unloading &amp; GST. Final quote confirmed by our team.</div>
                </div>
              )}
            </div>

            {/* map */}
            <div style={s('background:#fff;border:1px solid #E2E8F2;border-radius:12px;overflow:hidden;box-shadow:0 2px 10px rgba(10,27,51,.05);min-height:480px;position:relative')}>
              <div ref={mapDivRef} style={s('position:absolute;inset:0;width:100%;height:100%')} />
            </div>
          </div>
        </div>
      </section>

      {/* SERVICES */}
      <section id="services" style={s('background:#fff;padding:74px 0')}>
        <div style={s('max-width:1180px;margin:0 auto;padding:0 24px')}>
          <div style={s('margin-bottom:38px;max-width:620px')}>
            <div style={s('color:var(--accent,#EC5A5A);font-weight:700;letter-spacing:.14em;font-size:13px;text-transform:uppercase;margin-bottom:8px')}>What we haul</div>
            <h2 style={s("font-family:'Barlow Condensed';font-weight:800;font-size:46px;margin:0;color:#0A1B33;text-transform:uppercase;line-height:1")}>End-to-end road logistics</h2>
          </div>
          <div className="responsive-grid-3" style={s('display:grid;grid-template-columns:repeat(3,1fr);gap:20px')}>
            {SERVICES.map((sv) => (
              <div key={sv.title} className="svc-card" style={s('border:1px solid #E2E8F2;border-radius:10px;padding:26px;background:#fff')}>
                <div style={s('width:48px;height:48px;border-radius:8px;background:color-mix(in srgb, var(--accent,#EC5A5A) 12%, transparent);display:flex;align-items:center;justify-content:center;font-size:24px;margin-bottom:16px')}>{sv.icon}</div>
                <h3 style={s("font-family:'Barlow Condensed';font-weight:700;font-size:23px;margin:0 0 8px;color:#0A1B33;text-transform:uppercase")}>{sv.title}</h3>
                <p style={s('color:#5A6B82;font-size:15px;line-height:1.55;margin:0')}>{sv.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* WHY CHOOSE US */}
      <section id="why" style={s('background:#F4F6FA;padding:74px 0')}>
        <div style={s('max-width:920px;margin:0 auto;padding:0 24px')}>
          <div style={s('text-align:center;margin-bottom:44px')}>
            <h2 style={s("font-family:'Barlow Condensed';font-weight:800;font-size:46px;margin:0;color:#0A1B33;text-transform:uppercase;line-height:1")}>Why choose us?</h2>
            <p style={s('color:#5A6B82;font-size:17px;margin:12px 0 0')}>A 500+ truck network built to move your freight better than the rest.</p>
          </div>
          <div style={s('background:#fff;border:1px solid #E2E8F2;border-radius:14px;overflow:hidden;box-shadow:0 4px 18px rgba(10,27,51,.06)')}}>
            <div className="comparison-table" style={s('display:grid;grid-template-columns:1fr 150px 150px;align-items:center;border-bottom:1px solid #E2E8F2')}>
              <div style={s('padding:20px 26px')} />
              <div style={s("padding:20px 12px;text-align:center;background:var(--accent,#EC5A5A);color:#fff;font-family:'Barlow Condensed';font-weight:800;font-size:20px;text-transform:uppercase;letter-spacing:.02em")}>Deepak</div>
              <div style={s("padding:20px 12px;text-align:center;font-family:'Barlow Condensed';font-weight:700;font-size:20px;color:#7688a0;text-transform:uppercase")}>Others</div>
            </div>
            {COMPARE.map((label) => (
              <div key={label} className="comparison-table" style={s('display:grid;grid-template-columns:1fr 150px 150px;align-items:center;border-bottom:1px solid #EEF1F6')}>
                <div style={s('padding:18px 26px;font-size:16px;font-weight:600;color:#0A1B33')}>{label}</div>
                <div style={s('padding:18px 12px;display:flex;justify-content:center')}>
                  <div style={s('width:30px;height:30px;border-radius:50%;background:#1F9D57;color:#fff;display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:800')}>✓</div>
                </div>
                <div style={s('padding:18px 12px;display:flex;justify-content:center')}>
                  <div style={s('width:30px;height:30px;border-radius:50%;background:#1a1a1a;color:#fff;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:800')}>✕</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FLEET */}
      <section id="fleet" style={s('background:#0A1B33;padding:74px 0;color:#fff')}>
        <div style={s('max-width:1180px;margin:0 auto;padding:0 24px')}>
          <div style={s('display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:16px;margin-bottom:38px')}>
            <div>
              <div style={s('color:var(--accent,#EC5A5A);font-weight:700;letter-spacing:.14em;font-size:13px;text-transform:uppercase;margin-bottom:8px')}>Our fleet</div>
              <h2 style={s("font-family:'Barlow Condensed';font-weight:800;font-size:46px;margin:0;text-transform:uppercase;line-height:1")}>Right truck for every load</h2>
            </div>
            <a href="#quote" style={s('color:var(--accent,#EC5A5A);text-decoration:none;font-weight:700;font-size:15px')}>See availability →</a>
          </div>
          <div className="responsive-grid-3" style={s('display:grid;grid-template-columns:repeat(3,1fr);gap:20px')}>
            {FLEET.map((f) => (
              <div key={f.name} style={s('background:#0e2545;border:1px solid rgba(255,255,255,.09);border-radius:10px;overflow:hidden')}>
                <div style={s('aspect-ratio:16/10;background:repeating-linear-gradient(45deg,#13294a 0 14px,#102542 14px 28px);display:flex;align-items:center;justify-content:center;font-family:ui-monospace,monospace;font-size:12px;color:#6f86ab')}>[ {f.name} ]</div>
                <div style={s('padding:18px')}>
                  <h3 style={s("font-family:'Barlow Condensed';font-weight:700;font-size:22px;margin:0 0 4px;text-transform:uppercase")}>{f.name}</h3>
                  <div style={s('display:flex;gap:16px;color:#9fb0cc;font-size:14px;margin-top:8px')}>
                    <span>📦 {f.cap}</span>
                    <span>📏 {f.size}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section id="reviews" style={s('background:#fff;padding:74px 0')}>
        <div style={s('max-width:1180px;margin:0 auto;padding:0 24px')}>
          <div style={s('text-align:center;margin-bottom:44px;max-width:640px;margin-left:auto;margin-right:auto')}>
            <div style={s('color:var(--accent,#EC5A5A);font-weight:700;letter-spacing:.14em;font-size:13px;text-transform:uppercase;margin-bottom:8px')}>Customer feedback</div>
            <h2 style={s("font-family:'Barlow Condensed';font-weight:800;font-size:46px;margin:0;color:#0A1B33;text-transform:uppercase;line-height:1")}>Trusted by shippers across India</h2>
            <div style={s('display:flex;gap:8px;align-items:center;justify-content:center;margin-top:14px;color:#5A6B82;font-size:16px')}>
              <span style={s('color:#F5A623;font-size:19px;letter-spacing:2px')}>★★★★★</span> 4.8 / 5 average from 1,200+ shipments
            </div>
          </div>
          <div className="responsive-grid-3" style={s('display:grid;grid-template-columns:repeat(3,1fr);gap:22px')}>
            {TESTIMONIALS.map((t) => (
              <div key={t.name} style={s('border:1px solid #E2E8F2;border-radius:12px;padding:28px;background:#F4F6FA;display:flex;flex-direction:column;gap:16px')}>
                <div style={s('color:#F5A623;font-size:18px;letter-spacing:3px')}>★★★★★</div>
                <p style={s('color:#33435c;font-size:16px;line-height:1.6;margin:0;flex:1;text-wrap:pretty')}>“{t.quote}”</p>
                <div style={s('display:flex;align-items:center;gap:12px;padding-top:4px;border-top:1px solid #E2E8F2')}>
                  <div style={s("width:46px;height:46px;flex:none;border-radius:50%;background:var(--accent,#EC5A5A);color:#fff;display:flex;align-items:center;justify-content:center;font-family:'Barlow Condensed';font-weight:800;font-size:19px")}>{t.initials}</div>
                  <div style={s('line-height:1.25')}>
                    <div style={s('font-weight:700;color:#0A1B33;font-size:15px')}>{t.name}</div>
                    <div style={s('color:#7688a0;font-size:13px')}>{t.role}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* QUOTE */}
      <section id="quote" style={s('background:#F4F6FA;padding:74px 0')}>
        <div className="responsive-quote-grid" style={s('max-width:1180px;margin:0 auto;padding:0 24px;display:grid;grid-template-columns:1fr 1.1fr;gap:48px;align-items:start')}>
          <div>
            <div style={s('color:var(--accent,#EC5A5A);font-weight:700;letter-spacing:.14em;font-size:13px;text-transform:uppercase;margin-bottom:8px')}>Get a quote</div>
            <h2 style={s("font-family:'Barlow Condensed';font-weight:800;font-size:46px;margin:0 0 16px;color:#0A1B33;text-transform:uppercase;line-height:1")}>Tell us about<br />your shipment</h2>
            <p style={s('color:#5A6B82;font-size:17px;line-height:1.55;margin:0 0 26px')}>Share the details and our dispatch team will call you back within 30 minutes during working hours with a firm price.</p>
            <div style={s('display:flex;flex-direction:column;gap:14px')}>
              <div style={s('display:flex;gap:12px;align-items:center')}>
                <div style={s('width:40px;height:40px;border-radius:8px;background:var(--accent,#EC5A5A);color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px')}>☎</div>
                <div><div style={s('font-weight:700;color:#0A1B33')}>+91 124 456 7890</div><div style={s('font-size:13px;color:#7688a0')}>Dispatch, 24/7</div></div>
              </div>
              <div style={s('display:flex;gap:12px;align-items:center')}>
                <div style={s('width:40px;height:40px;border-radius:8px;background:#25D366;color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px')}>✆</div>
                <div><div style={s('font-weight:700;color:#0A1B33')}>WhatsApp us</div><div style={s('font-size:13px;color:#7688a0')}>+91 98123 45678</div></div>
              </div>
            </div>
          </div>
          <div style={s('background:#fff;border:1px solid #E2E8F2;border-radius:12px;padding:28px;box-shadow:0 2px 10px rgba(10,27,51,.05)')}>
            {quoteSent ? (
              <div style={s('text-align:center;padding:40px 10px;animation:dt-rise .4s ease both')}>
                <div style={s('width:64px;height:64px;border-radius:50%;background:color-mix(in srgb, var(--accent,#EC5A5A) 14%, transparent);color:var(--accent,#EC5A5A);display:flex;align-items:center;justify-content:center;font-size:32px;margin:0 auto 16px')}>✓</div>
                <h3 style={s("font-family:'Barlow Condensed';font-weight:800;font-size:30px;margin:0 0 8px;color:#0A1B33;text-transform:uppercase")}>Request received</h3>
                <p style={s('color:#5A6B82;font-size:16px;margin:0 0 20px')}>Thanks {quote.name} — our team will call you shortly.</p>
                <button onClick={() => { setQuoteSent(false); setQuote({ name: '', phone: '', from: '', to: '', msg: '' }); }} style={s("background:#F4F6FA;border:1px solid #cfd8e6;color:#0A1B33;font-weight:700;padding:10px 20px;border-radius:6px;cursor:pointer;font-family:'Barlow'")}>Send another</button>
              </div>
            ) : (
              <form onSubmit={submitQuote} style={s('display:flex;flex-direction:column;gap:14px')}>
                <div style={s('display:grid;grid-template-columns:1fr 1fr;gap:14px')}>
                  <div><label style={s('display:block;font-weight:700;font-size:13px;color:#0A1B33;margin-bottom:5px')}>Name</label><input required value={quote.name} onChange={(e) => setQuote({ ...quote, name: e.target.value })} style={s("width:100%;padding:11px 12px;border:1px solid #cfd8e6;border-radius:6px;font-size:15px;font-family:'Barlow'")} /></div>
                  <div><label style={s('display:block;font-weight:700;font-size:13px;color:#0A1B33;margin-bottom:5px')}>Phone</label><input required value={quote.phone} onChange={(e) => setQuote({ ...quote, phone: e.target.value })} style={s("width:100%;padding:11px 12px;border:1px solid #cfd8e6;border-radius:6px;font-size:15px;font-family:'Barlow'")} /></div>
                </div>
                <div style={s('display:grid;grid-template-columns:1fr 1fr;gap:14px')}>
                  <div><label style={s('display:block;font-weight:700;font-size:13px;color:#0A1B33;margin-bottom:5px')}>From</label><input value={quote.from} onChange={(e) => setQuote({ ...quote, from: e.target.value })} placeholder="Pickup city" style={s("width:100%;padding:11px 12px;border:1px solid #cfd8e6;border-radius:6px;font-size:15px;font-family:'Barlow'")} /></div>
                  <div><label style={s('display:block;font-weight:700;font-size:13px;color:#0A1B33;margin-bottom:5px')}>To</label><input value={quote.to} onChange={(e) => setQuote({ ...quote, to: e.target.value })} placeholder="Drop city" style={s("width:100%;padding:11px 12px;border:1px solid #cfd8e6;border-radius:6px;font-size:15px;font-family:'Barlow'")} /></div>
                </div>
                <div><label style={s('display:block;font-weight:700;font-size:13px;color:#0A1B33;margin-bottom:5px')}>Goods / notes</label><textarea onChange={(e) => setQuote({ ...quote, msg: e.target.value })} rows={3} placeholder="Type of goods, weight, preferred date…" style={s("width:100%;padding:11px 12px;border:1px solid #cfd8e6;border-radius:6px;font-size:15px;font-family:'Barlow';resize:vertical")} /></div>
                <button type="submit" style={s("background:var(--accent,#EC5A5A);color:#fff;border:none;font-weight:700;font-size:16px;padding:14px;border-radius:6px;cursor:pointer;font-family:'Barlow'")}>Request callback</button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* CONTACT / FOOTER */}
      <footer id="contact" style={s('background:#06101f;color:#c8d3e6;padding:56px 0 0')}>
        <div className="responsive-grid-1-1-1" style={s('max-width:1180px;margin:0 auto;padding:0 24px;display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:40px;padding-bottom:44px')}>
          <div>
            <div style={s('display:flex;align-items:center;gap:12px;margin-bottom:16px')}>
              <div style={s("width:40px;height:40px;background:var(--accent,#EC5A5A);border-radius:6px;display:flex;align-items:center;justify-content:center;font-family:'Barlow Condensed';font-weight:800;font-size:22px;color:#fff;transform:skewX(-6deg)")}>DT</div>
              <div style={s("font-family:'Barlow Condensed';font-weight:800;font-size:22px;color:#fff;text-transform:uppercase")}>Deepak Transport</div>
            </div>
            <p style={s('font-size:15px;line-height:1.6;color:#8ea3c4;max-width:340px;margin:0')}>Reliable road freight and logistics from Gurugram to every corner of India. Full-truckload, part-load, containers and door-to-door delivery.</p>
          </div>
          <div>
            <div style={s('font-weight:700;color:#fff;text-transform:uppercase;letter-spacing:.08em;font-size:14px;margin-bottom:14px')}>Reach us</div>
            <div style={s('display:flex;flex-direction:column;gap:9px;font-size:15px')}>
              <a href="tel:+911244567890" style={s('color:#c8d3e6;text-decoration:none')}>☎ +91 124 456 7890</a>
              <a href="https://wa.me/919812345678" target="_blank" rel="noreferrer" style={s('color:#c8d3e6;text-decoration:none')}>✆ +91 98123 45678 (WhatsApp)</a>
              <a href="mailto:hello@deepaktransport.in" style={s('color:#c8d3e6;text-decoration:none')}>✉ hello@deepaktransport.in</a>
              <span style={s('color:#8ea3c4')}>📍 Sector 34, Gurugram, HR 122001</span>
            </div>
          </div>
          <div>
            <div style={s('font-weight:700;color:#fff;text-transform:uppercase;letter-spacing:.08em;font-size:14px;margin-bottom:14px')}>Quick links</div>
            <div style={s('display:flex;flex-direction:column;gap:9px;font-size:15px')}>
              <a href="#calculator" style={s('color:#c8d3e6;text-decoration:none')}>Distance Calculator</a>
              <a href="#services" style={s('color:#c8d3e6;text-decoration:none')}>Services</a>
              <a href="#fleet" style={s('color:#c8d3e6;text-decoration:none')}>Fleet</a>
              <a href="#quote" style={s('color:#c8d3e6;text-decoration:none')}>Get a Quote</a>
            </div>
          </div>
        </div>
        <div style={s('border-top:1px solid rgba(255,255,255,.08)')}>
          <div style={s('max-width:1180px;margin:0 auto;padding:18px 24px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;font-size:13px;color:#6f86ab')}>
            <span>© 2026 Deepak Transport. All rights reserved.</span>
            <span>Maps © OpenStreetMap contributors · Routing by OSRM</span>
          </div>
        </div>
      </footer>

      {/* COOKIE / LOCATION CONSENT */}
      {showCookie && (
        <div style={s('position:fixed;left:24px;bottom:24px;z-index:3000;max-width:420px;background:#0A1B33;color:#fff;border:1px solid rgba(255,255,255,.12);border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.4);padding:22px;animation:dt-rise .4s ease both')}>
          <div style={s('display:flex;gap:14px;align-items:flex-start')}>
            <div style={s('width:42px;height:42px;flex:none;border-radius:8px;background:var(--accent,#EC5A5A);display:flex;align-items:center;justify-content:center;font-size:22px')}>🍪</div>
            <div>
              <h3 style={s("font-family:'Barlow Condensed';font-weight:800;font-size:22px;margin:0 0 6px;text-transform:uppercase")}>Cookies &amp; location</h3>
              <p style={s('font-size:14px;line-height:1.5;color:#b7c4da;margin:0')}>We use cookies to improve your experience. Allow <strong style={s('color:#fff')}>location access</strong> and we&apos;ll auto-fill your pickup point and center the route map on you.</p>
            </div>
          </div>
          <div style={s('display:flex;gap:10px;margin-top:18px')}>
            <button onClick={acceptCookies} style={s("flex:1;background:var(--accent,#EC5A5A);color:#fff;border:none;font-weight:700;font-size:15px;padding:12px;border-radius:6px;cursor:pointer;font-family:'Barlow'")}>Accept &amp; use my location</button>
            <button onClick={declineCookies} style={s("background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2);color:#c8d3e6;font-weight:700;font-size:15px;padding:12px 16px;border-radius:6px;cursor:pointer;font-family:'Barlow'")}>Decline</button>
          </div>
        </div>
      )}
    </div>
  );
}
