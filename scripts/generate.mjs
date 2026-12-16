// Gera os cards SVG do README (PT e EN) a partir da API do GitHub.
//
//   GITHUB_TOKEN=... node scripts/generate.mjs           -> dados reais
//   node scripts/generate.mjs --mock                     -> dados de teste
//   node scripts/generate.mjs --out pasta                -> muda a saída (padrão: dist)
//
// Sem dependências: só Node 20+.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const MOCK = args.includes("--mock");
const OUT = args.includes("--out") ? args[args.indexOf("--out") + 1] : join(ROOT, "dist");
const config = JSON.parse(readFileSync(join(ROOT, "scripts/config.json"), "utf8"));
const portrait = JSON.parse(readFileSync(join(ROOT, "assets/portrait.json"), "utf8"));

// ---------- tema ----------
const C = {
  bg: "#0D0912",
  border: "#6D28D9",
  panel: "#120C1A",
  text: "#F5F3FF",
  soft: "#C4B5FD",
  muted: "#7C7A85",
  accent: "#8B5CF6",
  levels: ["#2E1A55", "#4C1D95", "#6D28D9", "#8B5CF6", "#A78BFA", "#E9E3FF"],
  empty: ["#16111F", "#18121F", "#1A1426"],
};
const W = 900;
const PAD = 28;
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";

// ---------- utilidades ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fmt = (n) => n.toLocaleString("en-US");
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const d = (s) => `style="animation-delay:${s.toFixed(2)}s"`;
const textW = (s, size) => s.length * size * 0.6; // largura aproximada em fonte mono

function card(h, body, title) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" role="img">
<title>${esc(title)}</title>
<style>
.p{opacity:0;transform-box:fill-box;transform-origin:center;animation:pop .5s cubic-bezier(.2,.8,.3,1.4) forwards}
.f{opacity:0;animation:fade .6s ease-out forwards}
.g{opacity:0;transform-box:fill-box;transform-origin:bottom;animation:grow .45s ease-out forwards}
@keyframes pop{from{opacity:0;transform:scale(.2)}to{opacity:1;transform:scale(1)}}
@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes grow{from{opacity:0;transform:scaleY(0)}to{opacity:1;transform:scaleY(1)}}
text{font-family:${MONO}}
</style>
<rect x=".75" y=".75" width="${W - 1.5}" height="${h - 1.5}" rx="14" fill="${C.bg}" stroke="${C.border}" stroke-opacity=".35" stroke-width="1.5"/>
${body}
</svg>
`;
}

function sectionTitle(label, cmd, y = 44) {
  const cx = PAD + 18 + textW(label, 15) + 14;
  return `<rect class="f" x="${PAD}" y="${y - 11}" width="11" height="11" rx="2" fill="${C.accent}"/>
<text class="f" x="${PAD + 18}" y="${y}" font-size="15" font-weight="700" fill="${C.text}">${esc(label)}</text>
<text class="f" x="${cx}" y="${y}" font-size="13" fill="${C.muted}" ${d(0.15)}>${esc(cmd)}</text>`;
}

// fonte 5x7 para texto em quadradinhos
const FONT = {
  A: "01110 10001 10001 11111 10001 10001 10001", B: "11110 10001 10001 11110 10001 10001 11110",
  C: "01110 10001 10000 10000 10000 10001 01110", D: "11110 10001 10001 10001 10001 10001 11110",
  E: "11111 10000 10000 11110 10000 10000 11111", F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01110 10001 10000 10111 10001 10001 01111", H: "10001 10001 10001 11111 10001 10001 10001",
  I: "11111 00100 00100 00100 00100 00100 11111", J: "00111 00010 00010 00010 00010 10010 01100",
  K: "10001 10010 10100 11000 10100 10010 10001", L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001", N: "10001 11001 10101 10011 10001 10001 10001",
  O: "01110 10001 10001 10001 10001 10001 01110", P: "11110 10001 10001 11110 10000 10000 10000",
  Q: "01110 10001 10001 10001 10101 10010 01101", R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110", T: "11111 00100 00100 00100 00100 00100 00100",
  U: "10001 10001 10001 10001 10001 10001 01110", V: "10001 10001 10001 10001 10001 01010 00100",
  W: "10001 10001 10001 10101 10101 10101 01010", X: "10001 10001 01010 00100 01010 10001 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100", Z: "11111 00001 00010 00100 01000 10000 11111",
};

function pixelText(str, x, y, cell, gap, color, delay, rx = 2, advance = 6) {
  const out = [];
  [...str.toUpperCase()].forEach((ch, i) => {
    const rows = (FONT[ch] || "").split(" ");
    rows.forEach((row, r) =>
      [...row].forEach((bit, c) => {
        if (bit !== "1") return;
        const col = i * advance + c;
        out.push(
          `<rect class="p" x="${x + col * (cell + gap)}" y="${y + r * (cell + gap)}" width="${cell}" height="${cell}" rx="${rx}" fill="${color(col, r)}" ${d(delay(col, r))}/>`
        );
      })
    );
  });
  return out.join("\n");
}

const hash7 = (s) => createHash("sha1").update(s).digest("hex").slice(0, 7);

// ---------- textos fixos por idioma ----------
const T = {
  pt: {
    about: "sobre", stats: "estatísticas", langs: "linguagens", streak: "sequência",
    projects: "projetos", metrics: ["commits", "PRs", "issues", "estrelas", "repos"],
    lastYear: "* commits, PRs e issues do último ano",
    current: "sequência atual", longest: "maior sequência", total: "contribuições no último ano",
    days: (n) => (n === 1 ? "dia" : "dias"), noDesc: "sem descrição", noRepos: "nenhum repositório fixado ainda",
    months: ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"],
    thanks: "obrigado pela visita!",
  },
  en: {
    about: "about", stats: "stats", langs: "languages", streak: "streak",
    projects: "projects", metrics: ["commits", "PRs", "issues", "stars", "repos"],
    lastYear: "* commits, PRs and issues from the last year",
    current: "current streak", longest: "longest streak", total: "contributions in the last year",
    days: (n) => (n === 1 ? "day" : "days"), noDesc: "no description", noRepos: "no pinned repositories yet",
    months: ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"],
    thanks: "thanks for stopping by!",
  },
};

// ---------- cards ----------
function header(lang) {
  const r = rng(11);
  const H = PAD * 2 + 308;
  const size = portrait.size;
  const cell = 6, gap = 1;
  const out = [];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const lv = portrait.levels[y][x];
      const px = PAD + x * (cell + gap), py = PAD + y * (cell + gap);
      if (lv < 0) out.push(`<rect x="${px}" y="${py}" width="${cell}" height="${cell}" rx="1" fill="${pick(r, C.empty)}"/>`);
      else
        out.push(
          `<rect class="p" x="${px}" y="${py}" width="${cell}" height="${cell}" rx="1" fill="${C.levels[lv]}" ${d(y * 0.035 + r() * 0.6)}/>`
        );
    }
  const nx = PAD + 308 + 36, ny = 92;
  out.push(pixelText(config.name, nx, ny, 14, 3, () => pick(r, C.levels.slice(3)), (col) => 1.6 + col * 0.04 + r() * 0.2, 3));
  const ty = ny + 7 * 17 + 40;
  const t = config[lang];
  out.push(`<text class="f" x="${nx}" y="${ty}" font-size="15" font-weight="700" fill="${C.text}" ${d(2.8)}>${esc(t.headerLine1)}</text>`);
  out.push(`<rect class="f" x="${nx}" y="${ty + 17}" width="10" height="10" rx="2" fill="${C.accent}" ${d(3)}/>`);
  out.push(`<text class="f" x="${nx + 18}" y="${ty + 26}" font-size="13" fill="${C.muted}" ${d(3)}>${esc(t.headerLine2)}</text>`);
  return card(H, out.join("\n"), config.name);
}

function about(lang) {
  const lines = config[lang].about;
  const y0 = 84, step = 32;
  const H = y0 + lines.length * step - 4;
  const out = [sectionTitle(T[lang].about, "git log --oneline --graph")];
  out.push(
    `<line class="f" x1="40" y1="${y0 - 6}" x2="40" y2="${y0 + (lines.length - 1) * step - 6}" stroke="${C.levels[1]}" stroke-width="2" ${d(0.2)}/>`
  );
  lines.forEach((msg, i) => {
    const y = y0 + i * step;
    const delay = 0.3 + i * 0.18;
    const head = i === 0;
    out.push(`<rect class="p" x="35" y="${y - 11}" width="10" height="10" rx="2" fill="${head ? C.levels[5] : C.accent}" ${d(delay)}/>`);
    out.push(
      `<text class="f" x="62" y="${y}" font-size="13" ${d(delay)}><tspan fill="${C.levels[4]}">${hash7(msg)}</tspan>` +
        (head ? `<tspan dx="10" fill="${C.levels[5]}" font-weight="700">(HEAD -&gt; main)</tspan>` : "") +
        `<tspan dx="10" fill="${C.text}">${esc(msg)}</tspan></text>`
    );
  });
  return card(H, out.join("\n"), T[lang].about);
}

function stats(lang, data) {
  const t = T[lang];
  const H = 322;
  const out = [sectionTitle(t.stats, "gh api user --jq .stats")];
  const values = [data.commits, data.prs, data.issues, data.stars, data.repos];
  const max = Math.max(...values, 1);
  const cell = 14, gap = 3, maxRows = 10, bottom = 264;
  values.forEach((v, i) => {
    const x = 44 + i * 82;
    const rows = Math.max(1, Math.round(maxRows * Math.sqrt(v / max)));
    for (let rr = 0; rr < rows; rr++) {
      const lv = Math.min(5, 1 + Math.floor((rr / maxRows) * 5));
      for (let c = 0; c < 3; c++)
        out.push(
          `<rect class="g" x="${x + c * (cell + gap)}" y="${bottom - (rr + 1) * (cell + gap)}" width="${cell}" height="${cell}" rx="2" fill="${C.levels[lv]}" ${d(0.3 + i * 0.1 + rr * 0.05)}/>`
        );
    }
    const bw = 3 * cell + 2 * gap;
    const top = bottom - rows * (cell + gap);
    out.push(`<text class="f" x="${x + bw / 2}" y="${top - 10}" font-size="14" font-weight="700" fill="${C.text}" text-anchor="middle" ${d(0.5 + i * 0.1 + rows * 0.05)}>${fmt(v)}</text>`);
    out.push(`<text class="f" x="${x + bw / 2}" y="${bottom + 18}" font-size="11" fill="${C.muted}" text-anchor="middle" ${d(0.3 + i * 0.1)}>${t.metrics[i]}</text>`);
  });
  out.push(`<text class="f" x="${PAD}" y="${H - 16}" font-size="10" fill="${C.muted}" ${d(1)}>${esc(t.lastYear)}</text>`);

  // linguagens: waffle 10x10 + legenda
  const lx = 482, ly = 84;
  out.push(`<text class="f" x="${lx}" y="${ly}" font-size="13" font-weight="700" fill="${C.soft}" ${d(0.3)}>${t.langs}</text>`);
  const langs = data.languages.slice(0, 6);
  const shades = [C.levels[5], C.levels[4], C.levels[3], C.levels[2], C.levels[1], C.levels[0]];
  // distribui 100 células pelo método do maior resto
  const raw = langs.map((l) => l.pct);
  const base = raw.map(Math.floor);
  let left = 100 - base.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - base[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { base[i]++; left--; } });
  const cells = base.flatMap((n, i) => Array(n).fill(i));
  const wc = 13, wg = 3;
  for (let k = 0; k < 100; k++) {
    const col = k % 10, row = Math.floor(k / 10);
    const fill = cells[k] === undefined ? pick(rng(k), C.empty) : shades[cells[k]];
    out.push(`<rect class="p" x="${lx + col * (wc + wg)}" y="${ly + 16 + row * (wc + wg)}" width="${wc}" height="${wc}" rx="2" fill="${fill}" ${d(0.4 + k * 0.012)}/>`);
  }
  const gx = lx + 10 * (wc + wg) + 22;
  langs.forEach((l, i) => {
    const y = ly + 30 + i * 25;
    out.push(`<rect class="f" x="${gx}" y="${y - 10}" width="10" height="10" rx="2" fill="${shades[i]}" ${d(0.8 + i * 0.08)}/>`);
    out.push(`<text class="f" x="${gx + 18}" y="${y}" font-size="12" fill="${C.text}" ${d(0.8 + i * 0.08)}>${esc(l.name)}</text>`);
    out.push(`<text class="f" x="${W - PAD - 6}" y="${y}" font-size="12" fill="${C.muted}" text-anchor="end" ${d(0.8 + i * 0.08)}>${l.pct.toFixed(1)}%</text>`);
  });
  return card(H, out.join("\n"), t.stats);
}

function streak(lang, data) {
  const t = T[lang];
  const weeks = data.weeks.slice(-53);
  const cell = 11, gap = 3, step = cell + gap;
  const gridW = weeks.length * step - gap;
  const x0 = (W - gridW) / 2, y0 = 92;
  const H = 280;
  const out = [sectionTitle(t.streak, 'git log --since="1 year ago"')];
  const lvMap = { NONE: -1, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 5 };
  let lastMonth = -1, lastLabelX = -100;
  weeks.forEach((w, wi) => {
    const x = x0 + wi * step;
    const m = new Date(w.days[0].date + "T00:00:00Z").getUTCMonth();
    if (m !== lastMonth && x - lastLabelX > 30) {
      out.push(`<text class="f" x="${x}" y="${y0 - 10}" font-size="10" fill="${C.muted}">${t.months[m]}</text>`);
      lastLabelX = x;
    }
    lastMonth = m;
    w.days.forEach((day) => {
      const di = new Date(day.date + "T00:00:00Z").getUTCDay();
      const lv = lvMap[day.level] ?? -1;
      const fill = lv < 0 ? C.empty[(wi + di) % 3] : C.levels[lv];
      const cls = lv < 0 ? "" : `class="p" ${d(0.2 + wi * 0.02 + di * 0.01)}`;
      out.push(`<rect ${cls} x="${x}" y="${y0 + di * step}" width="${cell}" height="${cell}" rx="2" fill="${fill}"/>`);
    });
  });
  const sy = y0 + 7 * step + 50;
  const blocks = [
    [`${data.currentStreak} ${t.days(data.currentStreak)}`, t.current],
    [`${data.longestStreak} ${t.days(data.longestStreak)}`, t.longest],
    [fmt(data.totalContributions), t.total],
  ];
  blocks.forEach(([big, small], i) => {
    const x = x0 + i * (gridW / 3);
    out.push(`<text class="f" x="${x}" y="${sy}" font-size="24" font-weight="700" fill="${C.soft}" ${d(1.4 + i * 0.15)}>${esc(big)}</text>`);
    out.push(`<text class="f" x="${x}" y="${sy + 22}" font-size="12" fill="${C.muted}" ${d(1.5 + i * 0.15)}>${esc(small)}</text>`);
  });
  return card(H, out.join("\n"), t.streak);
}

function wrap(text, max, lines) {
  const words = text.split(/\s+/);
  const out = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max) { out.push(cur); cur = w; }
    else cur = (cur + " " + w).trim();
  }
  if (cur) out.push(cur);
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].slice(0, max - 1) + "…"; }
  return out;
}

function projects(lang, data) {
  const t = T[lang];
  const repos = data.pinned.slice(0, 4);
  const cw = (W - PAD * 2 - 16) / 2, ch = 118, y0 = 66;
  const rows = Math.max(1, Math.ceil(repos.length / 2));
  const H = y0 + rows * (ch + 16) + 8;
  const out = [sectionTitle(t.projects, "gh repo list --pinned")];
  if (!repos.length) out.push(`<text class="f" x="${PAD}" y="${y0 + 30}" font-size="13" fill="${C.muted}">${t.noRepos}</text>`);
  repos.forEach((repo, i) => {
    const x = PAD + (i % 2) * (cw + 16), y = y0 + Math.floor(i / 2) * (ch + 16);
    const delay = 0.2 + i * 0.15;
    out.push(`<rect class="f" x="${x}" y="${y}" width="${cw}" height="${ch}" rx="10" fill="${C.panel}" stroke="${C.border}" stroke-opacity=".4" ${d(delay)}/>`);
    const name = repo.name.length > 40 ? repo.name.slice(0, 39) + "…" : repo.name;
    out.push(`<text class="f" x="${x + 18}" y="${y + 30}" font-size="15" font-weight="700" fill="${C.soft}" ${d(delay + 0.05)}>${esc(name)}</text>`);
    wrap(repo.description || t.noDesc, 52, 2).forEach((line, li) =>
      out.push(`<text class="f" x="${x + 18}" y="${y + 56 + li * 18}" font-size="12" fill="${C.muted}" ${d(delay + 0.1)}>${esc(line)}</text>`)
    );
    const fy = y + ch - 18;
    const langName = repo.language || "—";
    out.push(`<rect class="f" x="${x + 18}" y="${fy - 9}" width="9" height="9" rx="2" fill="${C.accent}" ${d(delay + 0.15)}/>`);
    out.push(`<text class="f" x="${x + 34}" y="${fy}" font-size="12" fill="${C.text}" ${d(delay + 0.15)}>${esc(langName)}</text>`);
    out.push(`<text class="f" x="${x + 34 + textW(langName, 12) + 20}" y="${fy}" font-size="12" fill="${C.muted}" ${d(delay + 0.15)}>★ ${fmt(repo.stars)}</text>`);
  });
  return card(H, out.join("\n"), t.projects);
}

function footer(lang, data) {
  const t = T[lang];
  const n = Math.max(1, data.commits);
  const H = 214;
  const out = [];
  const line = (y, html, delay) => out.push(`<text class="f" x="${PAD}" y="${y}" font-size="13" ${d(delay)}>${html}</text>`);
  line(44, `<tspan fill="${C.accent}" font-weight="700">$</tspan><tspan dx="8" fill="${C.text}">git push origin main</tspan>`, 0.1);
  line(70, `<tspan fill="${C.muted}">Enumerating objects: ${fmt(n)}, done.</tspan>`, 0.5);
  line(92, `<tspan fill="${C.muted}">Writing objects: 100% (${fmt(n)}/${fmt(n)}), done.</tspan>`, 0.8);
  const count = 52, cell = 12, gap = 3.5;
  for (let i = 0; i < count; i++)
    out.push(`<rect class="p" x="${PAD + i * (cell + gap)}" y="108" width="${cell}" height="${cell}" rx="2" fill="${C.levels[2 + Math.floor((i / count) * 4)]}" ${d(1 + i * 0.03)}/>`);
  line(146, `<tspan fill="${C.muted}">To github.com/${esc(config.login)}/${esc(config.login)}.git</tspan>`, 2.7);
  line(168, `<tspan fill="${C.muted}">   ${hash7("a" + n)}..${hash7("b" + n)}</tspan><tspan dx="8" fill="${C.soft}">main -&gt; main</tspan>`, 2.9);
  line(194, `<tspan fill="${C.accent}">✦</tspan><tspan dx="8" fill="${C.text}">${esc(t.thanks)}</tspan>`, 3.2);
  return card(H, out.join("\n"), "git push");
}

// ---------- dados ----------
async function fetchData(login) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("Defina GITHUB_TOKEN (ou use --mock).");
  const query = `query($login:String!){user(login:$login){
    repositories(ownerAffiliations:OWNER,isFork:false,first:100,orderBy:{field:STARGAZERS,direction:DESC}){
      totalCount nodes{name description url stargazerCount primaryLanguage{name}
        languages(first:10,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}}
    pinnedItems(first:6,types:REPOSITORY){nodes{...on Repository{name description stargazerCount primaryLanguage{name}}}}
    contributionsCollection{totalCommitContributions restrictedContributionsCount totalPullRequestContributions totalIssueContributions
      contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}}}`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "readme-cards" },
    body: JSON.stringify({ query, variables: { login } }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  const u = json.data.user;
  const cc = u.contributionsCollection;

  const sizes = {};
  for (const repo of u.repositories.nodes)
    for (const e of repo.languages.edges) sizes[e.node.name] = (sizes[e.node.name] || 0) + e.size;
  const totalSize = Object.values(sizes).reduce((a, b) => a + b, 0) || 1;
  const languages = Object.entries(sizes)
    .map(([name, s]) => ({ name, pct: (s / totalSize) * 100 }))
    .sort((a, b) => b.pct - a.pct);

  const toRepo = (r) => ({ name: r.name, description: r.description, stars: r.stargazerCount, language: r.primaryLanguage?.name });
  let pinned = u.pinnedItems.nodes.map(toRepo);
  if (!pinned.length) pinned = u.repositories.nodes.slice(0, 4).map(toRepo);

  return {
    commits: cc.totalCommitContributions + cc.restrictedContributionsCount,
    prs: cc.totalPullRequestContributions,
    issues: cc.totalIssueContributions,
    stars: u.repositories.nodes.reduce((a, r) => a + r.stargazerCount, 0),
    repos: u.repositories.totalCount,
    languages,
    pinned,
    totalContributions: cc.contributionCalendar.totalContributions,
    weeks: cc.contributionCalendar.weeks.map((w) =>
      ({ days: w.contributionDays.map((x) => ({ date: x.date, count: x.contributionCount, level: x.contributionLevel })) })),
  };
}

function mockData() {
  const r = rng(5);
  const weeks = [];
  const end = new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 370 - start.getUTCDay());
  let week = { days: [] };
  for (let dt = new Date(start); dt <= end; dt.setUTCDate(dt.getUTCDate() + 1)) {
    const active = r() < 0.62;
    const count = active ? 1 + Math.floor(r() ** 2 * 14) : 0;
    const level = !count ? "NONE" : count < 3 ? "FIRST_QUARTILE" : count < 6 ? "SECOND_QUARTILE" : count < 9 ? "THIRD_QUARTILE" : "FOURTH_QUARTILE";
    week.days.push({ date: dt.toISOString().slice(0, 10), count, level });
    if (dt.getUTCDay() === 6) { weeks.push(week); week = { days: [] }; }
  }
  if (week.days.length) weeks.push(week);
  return {
    commits: 1284, prs: 96, issues: 41, stars: 23, repos: 37,
    languages: [
      { name: "TypeScript", pct: 46.2 }, { name: "JavaScript", pct: 21.4 }, { name: "CSS", pct: 12.8 },
      { name: "HTML", pct: 9.1 }, { name: "Python", pct: 6.3 }, { name: "Java", pct: 4.2 },
    ],
    pinned: [
      { name: "portal-locais-acessiveis", description: "Aplicação web colaborativa para consultar condições de acessibilidade de locais e serviços.", stars: 8, language: "TypeScript" },
      { name: "instagram2", description: "Clone do Instagram full-stack com Next.js, PostgreSQL, next-auth e Cloudinary.", stars: 5, language: "TypeScript" },
      { name: "pixel-game", description: "Jogo com personagem e sprites em pixel art feitos à mão.", stars: 3, language: "JavaScript" },
      { name: "rankup-plus", description: null, stars: 2, language: "Java" },
    ],
    totalContributions: weeks.flatMap((w) => w.days).reduce((a, x) => a + x.count, 0),
    weeks,
  };
}

function addStreaks(data) {
  const days = data.weeks.flatMap((w) => w.days);
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--; // hoje ainda sem contribuição não quebra a sequência
  let current = 0;
  while (i >= 0 && days[i].count > 0) { current++; i--; }
  let longest = 0, run = 0;
  for (const x of days) { run = x.count > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  return { ...data, currentStreak: current, longestStreak: longest };
}

// ---------- main ----------
const data = addStreaks(MOCK ? mockData() : await fetchData(config.login));
for (const lang of ["pt", "en"]) {
  const dir = join(OUT, lang);
  mkdirSync(dir, { recursive: true });
  const files = {
    "header.svg": header(lang),
    "about.svg": about(lang),
    "stats.svg": stats(lang, data),
    "streak.svg": streak(lang, data),
    "projects.svg": projects(lang, data),
    "footer.svg": footer(lang, data),
  };
  for (const [name, svg] of Object.entries(files)) writeFileSync(join(dir, name), svg);
}
console.log(`cards gerados em ${OUT}`);
