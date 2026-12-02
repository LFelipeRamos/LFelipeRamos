// Signature: the last 26 weeks of contributions flow along one baseline
// into the LF. monogram; the terracotta dot is "today".
import fs from 'node:fs/promises';
import path from 'node:path';

const USER = process.env.GITHUB_USER || 'LFelipeRamos';
const TOKEN = process.env.GITHUB_TOKEN;
const OUT_DIR = path.resolve(process.env.OUT_DIR || 'dist');
const WEEKS = 26;

if (!TOKEN) throw new Error('GITHUB_TOKEN is required to query the GitHub GraphQL API.');

const QUERY = `query ($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar { weeks { firstDay contributionDays { contributionCount } } }
    }
  }
}`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `bearer ${TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': `${USER}-profile-signature` },
  body: JSON.stringify({ query: QUERY, variables: { login: USER } }),
});
if (!res.ok) throw new Error(`GitHub GraphQL error: ${res.status} ${await res.text()}`);
const json = await res.json();
if (json.errors?.length) throw new Error(`GraphQL errors: ${JSON.stringify(json.errors)}`);

const data = json.data.user.contributionsCollection.contributionCalendar.weeks
  .slice(-WEEKS)
  .map((w) => ({ d: w.firstDay, c: w.contributionDays.reduce((sum, day) => sum + day.contributionCount, 0) }));

const W = 1200, H = 260;
const X0 = 28, X1 = 930;        // plot span
const BASE = 214;               // shared baseline (chart + letters + dot)
const TOP = 54;                 // tallest peak
const max = Math.max(1, ...data.map((d) => d.c));
const sx = (i) => X0 + (i * (X1 - X0)) / (WEEKS - 1);
const sy = (v) => BASE - Math.sqrt(v / max) * (BASE - TOP);   // sqrt keeps quiet weeks visible

const pts = data.map((d, i) => [sx(i), sy(d.c)]);

// monotone cubic (Fritsch–Carlson) so the curve never overshoots below the baseline
function monotonePath(p) {
  const n = p.length, dx = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; m[i] = (p[i + 1][1] - p[i][1]) / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${(p[i][0] + h).toFixed(1)} ${(p[i][1] + t[i] * h).toFixed(1)} ${(p[i + 1][0] - h).toFixed(1)} ${(p[i + 1][1] - t[i + 1] * h).toFixed(1)} ${p[i + 1][0].toFixed(1)} ${p[i + 1][1].toFixed(1)}`;
  }
  return d;
}
const line = monotonePath(pts);
const LX0 = 990;
const last = pts[pts.length - 1];
const tailEnd = LX0 - 26;
const tail = `M${last[0].toFixed(1)} ${last[1].toFixed(1)} C${(last[0] + 26).toFixed(1)} ${last[1].toFixed(1)} ${(tailEnd - 26).toFixed(1)} ${BASE} ${tailEnd} ${BASE}`;
const area = `${line} C${(last[0] + 26).toFixed(1)} ${last[1].toFixed(1)} ${(tailEnd - 26).toFixed(1)} ${BASE} ${tailEnd} ${BASE} L${X0} ${BASE} Z`;

// month ticks (pt-BR) at the first week that starts in a new month
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const months = [];
data.forEach((d, i) => {
  const mo = new Date(d.d + 'T12:00:00Z').getUTCMonth();
  const prev = i ? new Date(data[i - 1].d + 'T12:00:00Z').getUTCMonth() : -1;
  if (mo !== prev && i > 0) months.push([sx(i), MES[mo]]);
});

// LF. monogram drawn large, sitting on the shared baseline
const LX = 990, CAP = 112, SW = 9;
const L = `M${LX} ${BASE - CAP} V${BASE} H${LX + 62}`;
const FX = LX + 92;
const F = `M${FX} ${BASE} V${BASE - CAP} H${FX + 64} M${FX} ${BASE - CAP / 2 + 2} H${FX + 48}`;
const DOT = [FX + 74, BASE - 8];

const peakI = data.reduce((b, d, i) => (d.c > data[b].c ? i : b), 0);

function svg(mode) {
  const dk = mode === 'dark';
  const ink = dk ? '#ece8df' : '#1b1a18';
  const acc = dk ? '#e07543' : '#b4461a';
  const hair = dk ? '#30333b' : '#d8d1c4';
  const mute = dk ? '#7d7a73' : '#8a8378';
  const total = data.reduce((a, d) => a + d.c, 0);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t">
<title id="t">Luiz Felipe Ramos: ${total} contribuições nas últimas ${WEEKS} semanas, terminando no monograma LF.</title>
<defs>
  <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${acc}" stop-opacity="${dk ? 0.16 : 0.12}"/>
    <stop offset="1" stop-color="${acc}" stop-opacity="0"/>
  </linearGradient>
</defs>
<style>
  .draw{stroke-dasharray:1;animation:draw 2.4s cubic-bezier(.16,1,.3,1) .2s both}
  .area{animation:fade 1.2s ease-out 1.6s both}
  .link{animation:fade .8s ease-out 2.2s both}
  .dot{transform-origin:${DOT[0]}px ${DOT[1]}px;animation:pop .7s cubic-bezier(.34,1.56,.64,1) 2.6s both}
  .halo{transform-origin:${DOT[0]}px ${DOT[1]}px;opacity:0;animation:halo 3.2s ease-out 3s infinite}
  @keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
  @keyframes fade{from{opacity:0}}
  @keyframes pop{from{transform:scale(0)}}
  @keyframes halo{0%{opacity:.5;transform:scale(1)}70%,100%{opacity:0;transform:scale(3.2)}}
  @media (prefers-reduced-motion:reduce){.draw,.area,.link,.dot{animation:none}.halo{display:none}}
</style>
<g font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="15" fill="${mute}" letter-spacing=".04em">
  ${months.map(([x, m]) => `<line x1="${x.toFixed(1)}" y1="${BASE}" x2="${x.toFixed(1)}" y2="${BASE + 6}" stroke="${hair}" stroke-width="1"/><text x="${(x + 5).toFixed(1)}" y="${BASE + 34}">${m}</text>`).join('\n  ')}
</g>
<line x1="${X0}" y1="${BASE}" x2="${DOT[0] - 14}" y2="${BASE}" stroke="${hair}" stroke-width="1"/>
<path class="area" d="${area}" fill="url(#fade)"/>
<path class="draw" pathLength="1" d="${line}" fill="none" stroke="${acc}" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/>
<circle cx="${pts[peakI][0].toFixed(1)}" cy="${pts[peakI][1].toFixed(1)}" r="3.5" fill="${acc}" class="area"/>
<path class="draw" pathLength="1" d="${L}" fill="none" stroke="${ink}" stroke-width="${SW}" stroke-linecap="round" stroke-linejoin="round"/>
<path class="draw" pathLength="1" d="${F}" fill="none" stroke="${ink}" stroke-width="${SW}" stroke-linecap="round" stroke-linejoin="round"/>
<path class="link" d="${tail}" fill="none" stroke="${acc}" stroke-width="1.6" stroke-dasharray="1 6" stroke-linecap="round"/>
<circle class="halo" cx="${DOT[0]}" cy="${DOT[1]}" r="8" fill="none" stroke="${acc}" stroke-width="1.5"/>
<circle class="dot" cx="${DOT[0]}" cy="${DOT[1]}" r="8.5" fill="${acc}"/>
</svg>`;
}
await fs.mkdir(OUT_DIR, { recursive: true });
await fs.writeFile(path.join(OUT_DIR, 'signature-dark.svg'), svg('dark'));
await fs.writeFile(path.join(OUT_DIR, 'signature-light.svg'), svg('light'));
console.log(`Generated signature SVGs: ${data.reduce((a, d) => a + d.c, 0)} contributions in ${data.length} weeks`);
