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
      repositories(
        first: 6
        orderBy: { field: PUSHED_AT, direction: DESC }
        ownerAffiliations: OWNER
      ) {
        nodes {
          name
          defaultBranchRef {
            target {
              ... on Commit {
                abbreviatedOid
              }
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

  const user = json.data.user;
  const calendar = user.contributionsCollection.contributionCalendar;
  const weeks = calendar.weeks
    .slice(-24)
    .map((w) => w.contributionDays.reduce((sum, d) => sum + d.contributionCount, 0));

  const latestRepo = user.repositories.nodes.find((r) => r.defaultBranchRef?.target?.abbreviatedOid);
  const sha = latestRepo?.defaultBranchRef?.target?.abbreviatedOid || '0000000';
  const d20 = (parseInt(sha, 16) % 20) + 1;

  return {
    weeks,
    total24w: weeks.reduce((a, b) => a + b, 0),
    sha,
    d20,
  };
}

function lfMark(x, y, size, mode) {
  const s = (size / 48).toFixed(4);
  const bg = mode === 'dark' ? '#181a1f' : '#18181a';
  const stroke = mode === 'dark' ? '#2f333d' : '#18181a';
  return `<g transform="translate(${x},${y}) scale(${s})">
    <rect width="48" height="48" rx="11" fill="${bg}" stroke="${stroke}" stroke-width="1.4" />
    <path d="M13 14.5v19h9.5" fill="none" stroke="#eceae4" stroke-width="2.9" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M26.2 14.5h9M26.2 14.5v19M26.2 24h6.6" fill="none" stroke="#eceae4" stroke-width="2.9" stroke-linecap="round" stroke-linejoin="round" />
    <circle cx="36" cy="33.5" r="2.9" fill="#e07543" />
  </g>`;
}

function d20Mark(x, y, size) {
  const s = (size / 64).toFixed(4);
  return `<g transform="translate(${x},${y}) scale(${s})">
    <rect width="64" height="64" rx="14" fill="#6f1819" />
    <path d="M32 7 53 22l-8 26-13 9-13-9-8-26z" fill="#d2a85b" />
    <path d="m32 15 12 9-5 16-7 5-7-5-5-16zm0 5-6 5 3 10h6l3-10z" fill="#241514" />
  </g>`;
}

function renderSvg({ weeks, total24w, sha, d20 }, mode) {
  const dark = mode === 'dark';
  const bg = dark ? '#121316' : '#faf8f5';
  const border = dark ? '#262932' : '#dfd9ce';
  const ink = dark ? '#eceae4' : '#18181a';
  const muted = dark ? '#9b9992' : '#5c5851';
  const accent = dark ? '#e07543' : '#a63d12';
  const gold = dark ? '#d2a85b' : '#8a6a2a';

  const maxV = Math.max(...weeks, 1);
  const startX = 68;
  const endX = 918;
  const stepX = (endX - startX) / Math.max(weeks.length - 1, 1);
  const baseY = 172;
  const peakSpan = 124;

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
  const d20cx = 1068;
  const d20cy = 112;
  edges.push(
    `<line x1="${last.x.toFixed(1)}" y1="${last.y.toFixed(1)}" x2="${d20cx - 74}" y2="${d20cy}" stroke="${gold}" stroke-opacity="0.32" stroke-width="1.15" stroke-dasharray="3 4" />`,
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

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="248" viewBox="0 0 1200 248" role="img" aria-labelledby="title desc">
  <title id="title">Grafo de contribuições — Luiz Felipe Ramos</title>
  <desc id="desc">Últimas 24 semanas (${total24w} commits), arcos de Fibonacci e emblema Dice &amp; Dragons com rolagem d20 ${d20} derivada do commit ${sha}.</desc>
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
      <rect x="1" y="1" width="1198" height="246" rx="14" />
    </clipPath>
    <linearGradient id="curve-fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${accent}" stop-opacity="${dark ? '0.11' : '0.09'}" />
      <stop offset="100%" stop-color="${accent}" stop-opacity="0" />
    </linearGradient>
  </defs>
  <g clip-path="url(#frame-clip)">
    <rect width="1200" height="248" fill="${bg}" />

    <!-- Fibonacci golden-ratio engraving arcs -->
    <g fill="none" stroke-linecap="round">
      <path d="M 118 248 A 210 210 0 0 1 328 38" stroke="${ink}" stroke-opacity="0.065" stroke-width="1.1" />
      <path d="M 328 38 A 130 130 0 0 1 458 168" stroke="${gold}" stroke-opacity="0.14" stroke-width="1.05" />
      <path d="M 458 168 A 80 80 0 0 1 378 248" stroke="${accent}" stroke-opacity="0.14" stroke-width="1.05" />
      <path d="M 556 248 A 248 248 0 0 1 804 0" stroke="${ink}" stroke-opacity="0.055" stroke-width="1" />
      <path d="M 734 42 A 150 150 0 0 1 884 192" stroke="${gold}" stroke-opacity="0.12" stroke-width="1" />
    </g>

    <!-- Generative 24-week commit constellation -->
    <path d="${areaPath}" fill="url(#curve-fade)" />
    <line x1="48" y1="${baseY}" x2="940" y2="${baseY}" stroke="${ink}" stroke-opacity="0.1" stroke-width="1" />
    ${edges.join('\n    ')}
    <path class="trace-pulse" d="${linePath}" fill="none" stroke="${gold}" stroke-opacity="0.72" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
    ${nodes.join('\n    ')}

    <!-- Dice & Dragons orbital geometry -->
    <g class="orbit-cw">
      <polygon points="${d20cx},${d20cy - 80} ${d20cx + 76},${d20cy - 25} ${d20cx + 47},${d20cy + 65} ${d20cx - 47},${d20cy + 65} ${d20cx - 76},${d20cy - 25}" fill="none" stroke="${gold}" stroke-opacity="0.28" stroke-width="1.15" />
      <circle cx="${d20cx}" cy="${d20cy - 80}" r="3" fill="${accent}" />
      <circle cx="${d20cx + 47}" cy="${d20cy + 65}" r="2.4" fill="${gold}" />
    </g>
    <g class="orbit-ccw">
      <circle cx="${d20cx}" cy="${d20cy}" r="106" fill="none" stroke="${ink}" stroke-opacity="0.085" stroke-width="1" stroke-dasharray="4 8" />
      <polygon points="${d20cx},${d20cy - 60} ${d20cx + 57},${d20cy - 18} ${d20cx + 35},${d20cy + 49} ${d20cx - 35},${d20cy + 49} ${d20cx - 57},${d20cy - 18}" fill="none" stroke="${accent}" stroke-opacity="0.26" stroke-width="1" />
    </g>
    ${d20Mark(d20cx - 28, d20cy - 28, 56)}

    <!-- Origin mark & real commit telemetry -->
    ${lfMark(38, 192, 36, mode)}
    <text x="88" y="215" fill="${muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="12">24w · ${total24w} commits · ${sha} · d20 → <tspan fill="${accent}" font-weight="700">${d20}</tspan></text>
  </g>
  <rect x="0.75" y="0.75" width="1198.5" height="246.5" rx="14" fill="none" stroke="${border}" stroke-width="1.5" />
</svg>
`;
}

async function main() {
  const data = await fetchGitHubData();
  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.writeFile(path.join(OUT_DIR, 'graph-dark.svg'), renderSvg(data, 'dark'), 'utf8');
  await fs.writeFile(path.join(OUT_DIR, 'graph-light.svg'), renderSvg(data, 'light'), 'utf8');
  console.log(
    `Generated graph-dark.svg and graph-light.svg (${data.total24w} commits in 24w, sha=${data.sha}, d20=${data.d20})`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
