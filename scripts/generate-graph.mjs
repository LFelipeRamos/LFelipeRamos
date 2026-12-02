import fs from 'node:fs/promises';
import path from 'node:path';

const USER = process.env.GITHUB_USER || 'LFelipeRamos';
const TOKEN = process.env.GITHUB_TOKEN;
const OUT_DIR = path.resolve(process.env.OUT_DIR || 'dist');

if (!TOKEN) {
  throw new Error('GITHUB_TOKEN is required to query the GitHub GraphQL API.');
}

const QUERY = `
  query ($login: String!) {
    user(login: $login) {
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            firstDay
            contributionDays {
              contributionCount
              date
            }
          }
        }
      }
    }
  }
`;

async function fetchGitHubData() {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `bearer ${TOKEN}`,
      'Content-Type': 'application/json',
      'User-Agent': `${USER}-profile-graph`,
    },
    body: JSON.stringify({ query: QUERY, variables: { login: USER } }),
  });

  if (!res.ok) {
    throw new Error(`GitHub GraphQL error: ${res.status} ${await res.text()}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GraphQL errors: ${JSON.stringify(json.errors)}`);
  }

  const calendar = json.data.user.contributionsCollection.contributionCalendar;
  const weeks = calendar.weeks
    .slice(-24)
    .map((w) => w.contributionDays.reduce((sum, d) => sum + d.contributionCount, 0));

  return {
    weeks,
    total24w: weeks.reduce((a, b) => a + b, 0),
  };
}

function lfMark(x, y, size, mode) {
  const s = (size / 64).toFixed(4);
  const bg = mode === 'dark' ? '#181a1f' : '#18181a';
  const stroke = mode === 'dark' ? '#2e323c' : '#18181a';
  return `<g transform="translate(${x},${y}) scale(${s})">
    <rect width="64" height="64" rx="14" fill="${bg}" />
    <rect x="1.5" y="1.5" width="61" height="61" rx="12.5" fill="none" stroke="${stroke}" stroke-width="2" />
    <path d="M17 19v26h13" fill="none" stroke="#eceae4" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M35 19h12M35 19v26M35 32h9" fill="none" stroke="#eceae4" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
    <circle cx="48" cy="45" r="4" fill="#e07543" />
  </g>`;
}

function renderSvg({ weeks, total24w }, mode) {
  const dark = mode === 'dark';
  const bg = dark ? '#121316' : '#faf8f5';
  const border = dark ? '#262932' : '#dfd9ce';
  const ink = dark ? '#eceae4' : '#18181a';
  const accent = dark ? '#e07543' : '#a63d12';
  const gold = dark ? '#d2a85b' : '#8a6a2a';

  const height = 216;
  const maxV = Math.max(...weeks, 1);
  const startX = 64;
  const endX = 918;
  const stepX = (endX - startX) / Math.max(weeks.length - 1, 1);
  const baseY = 172;
  const peakSpan = 128;

  const pts = weeks.map((val, i) => {
    const x = startX + i * stepX;
    const norm = val > 0 ? Math.sqrt(val / maxV) : 0;
    const y = baseY - norm * peakSpan;
    const r = val === 0 ? 2.1 : 2.8 + norm * 3.8;
    return { x, y, r, val };
  });

  const linePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `M ${pts[0].x.toFixed(1)} ${baseY} ${pts
    .map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ')} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY} Z`;

  const edges = [];
  for (let i = 0; i < pts.length; i++) {
    if (i + 1 < pts.length) {
      const active = pts[i].val > 0 || pts[i + 1].val > 0;
      edges.push(
        `<line x1="${pts[i].x.toFixed(1)}" y1="${pts[i].y.toFixed(1)}" x2="${pts[i + 1].x.toFixed(1)}" y2="${pts[i + 1].y.toFixed(1)}" stroke="${active ? accent : ink}" stroke-opacity="${active ? 0.44 : 0.1}" stroke-width="${active ? 1.35 : 1}" />`,
      );
    }
    if (i + 2 < pts.length && pts[i].val >= 12 && pts[i + 2].val >= 12) {
      edges.push(
        `<line x1="${pts[i].x.toFixed(1)}" y1="${pts[i].y.toFixed(1)}" x2="${pts[i + 2].x.toFixed(1)}" y2="${pts[i + 2].y.toFixed(1)}" stroke="${gold}" stroke-opacity="0.22" stroke-width="1" />`,
      );
    }
    if (i + 3 < pts.length && pts[i].val >= 25 && pts[i + 3].val >= 12) {
      edges.push(
        `<line x1="${pts[i].x.toFixed(1)}" y1="${pts[i].y.toFixed(1)}" x2="${pts[i + 3].x.toFixed(1)}" y2="${pts[i + 3].y.toFixed(1)}" stroke="${ink}" stroke-opacity="0.1" stroke-width="1" />`,
      );
    }
    if (pts[i].val > 0) {
      edges.push(
        `<line x1="${pts[i].x.toFixed(1)}" y1="${pts[i].y.toFixed(1)}" x2="${pts[i].x.toFixed(1)}" y2="${baseY}" stroke="${ink}" stroke-opacity="0.065" stroke-width="1" />`,
      );
    }
  }

  const last = pts[pts.length - 1];
  const orbX = 1068;
  const orbY = 108;
  edges.push(
    `<line x1="${last.x.toFixed(1)}" y1="${last.y.toFixed(1)}" x2="${orbX - 74}" y2="${orbY}" stroke="${gold}" stroke-opacity="0.32" stroke-width="1.15" stroke-dasharray="3 4" />`,
  );

  const nodes = [];
  let peakIndex = 0;
  for (const p of pts) {
    if (p.val === 0) {
      nodes.push(
        `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r.toFixed(1)}" fill="${bg}" stroke="${ink}" stroke-opacity="0.22" stroke-width="1" />`,
      );
    } else if (p.val >= Math.max(20, maxV * 0.45)) {
      const delay = (peakIndex++ * 0.85).toFixed(2);
      nodes.push(
        `<circle class="peak-ring" style="animation-delay:${delay}s" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(p.r + 5).toFixed(1)}" fill="none" stroke="${accent}" stroke-opacity="0.28" stroke-width="1" />`,
      );
      nodes.push(
        `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r.toFixed(1)}" fill="${accent}" fill-opacity="0.96" />`,
      );
    } else {
      nodes.push(
        `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r.toFixed(1)}" fill="${gold}" fill-opacity="0.86" />`,
      );
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${height}" viewBox="0 0 1200 ${height}" role="img" aria-labelledby="title desc">
  <title id="title">Grafo de contribuições — Luiz Felipe Ramos</title>
  <desc id="desc">Visualização geométrica das últimas 24 semanas (${total24w} commits), arcos de Fibonacci e monograma LF.</desc>
  <style>
    @keyframes orbitCw {
      from { transform: rotate(0deg); }
      to   { transform: rotate(360deg); }
    }
    @keyframes orbitCcw {
      from { transform: rotate(360deg); }
      to   { transform: rotate(0deg); }
    }
    @keyframes peakBreathe {
      0%, 100% { stroke-opacity: 0.22; }
      50%      { stroke-opacity: 0.62; }
    }
    @keyframes traceFlow {
      from { stroke-dashoffset: 1300; }
      to   { stroke-dashoffset: -260; }
    }
    .orbit-cw {
      transform-box: fill-box;
      transform-origin: center;
      animation: orbitCw 38s linear infinite;
    }
    .orbit-ccw {
      transform-box: fill-box;
      transform-origin: center;
      animation: orbitCcw 58s linear infinite;
    }
    .peak-ring {
      animation: peakBreathe 5.2s ease-in-out infinite;
    }
    .trace-pulse {
      stroke-dasharray: 120 1440;
      animation: traceFlow 9.5s ease-in-out infinite;
    }
    @media (prefers-reduced-motion: reduce) {
      .orbit-cw, .orbit-ccw, .peak-ring, .trace-pulse { animation: none; }
      .trace-pulse { stroke-opacity: 0; }
    }
  </style>
  <defs>
    <clipPath id="frame-clip">
      <rect x="1" y="1" width="1198" height="${height - 2}" rx="14" />
    </clipPath>
    <linearGradient id="curve-fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${accent}" stop-opacity="${dark ? '0.11' : '0.09'}" />
      <stop offset="100%" stop-color="${accent}" stop-opacity="0" />
    </linearGradient>
  </defs>
  <g clip-path="url(#frame-clip)">
    <rect width="1200" height="${height}" fill="${bg}" />

    <!-- Fibonacci golden-ratio engraving arcs -->
    <g fill="none" stroke-linecap="round">
      <path d="M 118 ${height} A 196 196 0 0 1 314 20" stroke="${ink}" stroke-opacity="0.065" stroke-width="1.1" />
      <path d="M 314 20 A 122 122 0 0 1 436 142" stroke="${gold}" stroke-opacity="0.14" stroke-width="1.05" />
      <path d="M 436 142 A 74 74 0 0 1 362 ${height}" stroke="${accent}" stroke-opacity="0.14" stroke-width="1.05" />
      <path d="M 556 ${height} A 224 224 0 0 1 780 -8" stroke="${ink}" stroke-opacity="0.055" stroke-width="1" />
      <path d="M 734 32 A 142 142 0 0 1 876 174" stroke="${gold}" stroke-opacity="0.12" stroke-width="1" />
    </g>

    <!-- Generative 24-week commit constellation -->
    <path d="${areaPath}" fill="url(#curve-fade)" />
    <line x1="48" y1="${baseY}" x2="940" y2="${baseY}" stroke="${ink}" stroke-opacity="0.1" stroke-width="1" />
    ${edges.join('\n    ')}
    <path class="trace-pulse" d="${linePath}" fill="none" stroke="${gold}" stroke-opacity="0.72" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
    ${nodes.join('\n    ')}

    <!-- Geometric orbital geometry centered on LF. mark -->
    <g class="orbit-cw">
      <polygon points="${orbX},${orbY - 76} ${orbX + 72},${orbY - 23} ${orbX + 45},${orbY + 62} ${orbX - 45},${orbY + 62} ${orbX - 72},${orbY - 23}" fill="none" stroke="${gold}" stroke-opacity="0.28" stroke-width="1.15" />
      <circle cx="${orbX}" cy="${orbY - 76}" r="3" fill="${accent}" />
      <circle cx="${orbX + 45}" cy="${orbY + 62}" r="2.4" fill="${gold}" />
    </g>
    <g class="orbit-ccw">
      <circle cx="${orbX}" cy="${orbY}" r="98" fill="none" stroke="${ink}" stroke-opacity="0.085" stroke-width="1" stroke-dasharray="4 8" />
      <polygon points="${orbX},${orbY - 58} ${orbX + 55},${orbY - 18} ${orbX + 34},${orbY + 47} ${orbX - 34},${orbY + 47} ${orbX - 55},${orbY - 18}" fill="none" stroke="${accent}" stroke-opacity="0.26" stroke-width="1" />
    </g>
    ${lfMark(orbX - 28, orbY - 28, 56, mode)}
  </g>
  <rect x="0.75" y="0.75" width="1198.5" height="${height - 1.5}" rx="14" fill="none" stroke="${border}" stroke-width="1.5" />
</svg>
`;
}

async function main() {
  const data = await fetchGitHubData();
  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.writeFile(path.join(OUT_DIR, 'graph-dark.svg'), renderSvg(data, 'dark'), 'utf8');
  await fs.writeFile(path.join(OUT_DIR, 'graph-light.svg'), renderSvg(data, 'light'), 'utf8');
  console.log(`Generated graph-dark.svg and graph-light.svg (${data.total24w} commits in 24w)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
