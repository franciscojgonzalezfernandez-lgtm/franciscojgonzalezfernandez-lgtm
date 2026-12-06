// Builds the animated SVGs shown in README.md from data/profile.json.
// Run: node scripts/build.mjs  (set GITHUB_TOKEN to raise the API rate limit)
// With network access, each departure's time becomes the date of the repo's last push.
import { readFile, writeFile } from "node:fs/promises";

const root = new URL("..", import.meta.url);
const data = JSON.parse(await readFile(new URL("data/profile.json", root), "utf8"));

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const r2 = (n) => Math.round(n * 100) / 100;

const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const W = 840;

// ---------- live data ----------
async function lastPush(repo) {
  try {
    const headers = { "User-Agent": "profile-readme-build", Accept: "application/vnd.github+json" };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const res = await fetch(`https://api.github.com/repos/${data.owner}/${repo}`, { headers, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const { pushed_at } = await res.json();
    const d = new Date(pushed_at);
    return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  } catch {
    return null;
  }
}

for (const row of data.departures.rows) {
  const t = row.repo && (await lastPush(row.repo));
  if (t) row.time = t;
}

// ---------- terminal ----------
function terminal(cfg, shipping) {
  const lh = 24, top = 70, padX = 24;
  const colors = { w: "#e6edf3", b: "#8fd3ff", d: "#7d8590", y: "#e3b341", g: "#3fb950", p: "#d97757", live: "#3fb950", soon: "#e3b341" };
  const css = [];
  const body = [];
  let t = 0.3; // seconds
  const lines = cfg.lines.map((l) => (l.ls ? { ls: true } : l));
  lines.forEach((l, i) => {
    const y = top + i * lh;
    if (l.cmd) {
      const dur = r2(Math.max(0.35, l.cmd.length * 0.055));
      css.push(`.c${i}{animation:type ${dur}s steps(${l.cmd.length}) ${r2(t + 0.25)}s both}.l${i}{animation:fade .01s ${r2(t)}s both}`);
      body.push(
        `<g class="l${i}"><text x="${padX}" y="${y}" fill="${colors.p}">${esc(cfg.prompt)}</text>` +
          `<text class="c${i}" x="${padX + (cfg.prompt.length + 1) * 8.43}" y="${y}" fill="${colors.w}">${esc(l.cmd)}</text></g>`
      );
      t += 0.25 + dur + 0.35;
    } else {
      const spans = l.ls
        ? shipping.map((s) => `<tspan fill="${colors[s.tone] || colors.w}">${esc(s.slug)}/</tspan>`).join("<tspan>  </tspan>")
        : l.out.map((p) => `<tspan fill="${colors[p.c] || colors.w}">${esc(p.t)}</tspan>`).join("");
      css.push(`.l${i}{animation:fade .25s ${r2(t)}s both}`);
      body.push(`<text class="l${i}" x="${padX}" y="${y}" xml:space="preserve">${spans}</text>`);
      t += 0.16;
    }
  });
  const yEnd = top + lines.length * lh;
  css.push(`.cur{animation:fade .01s ${r2(t + 0.2)}s both,blink 1.1s steps(1) ${r2(t + 0.2)}s infinite}.pe{animation:fade .01s ${r2(t + 0.2)}s both}`);
  body.push(
    `<text class="pe" x="${padX}" y="${yEnd}" fill="${colors.p}">${esc(cfg.prompt)}</text>` +
      `<rect class="cur" x="${padX + (cfg.prompt.length + 1) * 8.43}" y="${yEnd - 14}" width="9" height="18" fill="${colors.w}"/>`
  );
  const H = yEnd + 30;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="tt td">
<title id="tt">Terminal: whoami, career log and projects</title>
<desc id="td">${esc(cfg.lines.filter((l) => l.out).map((l) => l.out.map((p) => p.t).join("")).join(". "))}. Shipping: ${esc(shipping.map((s) => s.slug).join(", "))}.</desc>
<style>
text{font:14px ${MONO};white-space:pre}
@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes type{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}
@keyframes blink{50%{opacity:0}}
${css.join("\n")}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="12" fill="#0d1117" stroke="#30363d"/>
<path d="M.5 40.5h${W - 1}" stroke="#30363d"/>
<circle cx="22" cy="20" r="6" fill="#ff5f57"/><circle cx="42" cy="20" r="6" fill="#febc2e"/><circle cx="62" cy="20" r="6" fill="#28c840"/>
<text x="${W / 2}" y="25" text-anchor="middle" fill="#7d8590" style="font:13px ${SANS}">${esc(cfg.title)}</text>
${body.join("\n")}
</svg>
`;
}

// ---------- split-flap board ----------
function board(cfg, seed) {
  const rowH = 62, top = 96, cw = 16;
  const x = { time: 24, name: 116, track: 628, status: 700 };
  const tones = { live: "#4ade80", soon: "#ffd23f", past: "#9aa0aa" };
  const glyphs = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789";
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const css = [];
  const out = [];
  let n = 0;

  const tiles = (text, x0, y, color, delay0) => {
    const chars = [...text];
    return chars
      .map((ch, i) => {
        const cx = x0 + i * cw + (cw - 2) / 2;
        if (ch === " ") return "";
        const d = r2(delay0 + i * 0.035);
        const k = n++;
        css.push(`.x${k}{animation:hide .01s ${d}s both}.r${k}{animation:flip .22s ${d}s both}`);
        const scramble = glyphs[Math.floor(rnd() * glyphs.length)];
        return (
          `<rect x="${x0 + i * cw}" y="${y}" width="${cw - 2}" height="28" rx="2" fill="#1d1f25"/>` +
          `<text class="x x${k}" x="${cx}" y="${y + 20}" fill="#6b7280">${scramble}</text>` +
          `<text class="r${k} t" x="${cx}" y="${y + 20}" fill="${color}">${esc(ch)}</text>` +
          `<path d="M${x0 + i * cw} ${y + 14}h${cw - 2}" stroke="#000" stroke-opacity=".55"/>`
        );
      })
      .join("");
  };

  cfg.rows.forEach((row, ri) => {
    const y = top + ri * rowH;
    const d0 = 0.3 + ri * 0.3;
    out.push(`<path d="M16 ${y - 10}h${W - 32}" stroke="#2a2c33"/>`);
    out.push(tiles(row.time, x.time, y, "#ffd23f", d0));
    out.push(tiles(row.name, x.name, y, "#f2f2f2", d0 + 0.1));
    out.push(`<text x="${x.name}" y="${y + 46}" class="sub">${esc(row.sub)}</text>`);
    out.push(`<text x="${x.track + 20}" y="${y + 20}" class="trk" text-anchor="middle">${esc(row.track)}</text>`);
    const k = n++;
    css.push(`.r${k}{animation:fade .3s ${r2(d0 + 0.9)}s both}`);
    out.push(`<text class="r${k} st" x="${W - 24}" y="${y + 20}" text-anchor="end" fill="${tones[row.tone] || tones.past}">${esc(row.status)}</text>`);
  });

  const H = top + cfg.rows.length * rowH + (cfg.footer ? 26 : 6);
  const head = `<text x="24" y="44" class="h">${esc(cfg.title)}</text>
<text x="${W - 24}" y="44" class="hs" text-anchor="end">${esc(cfg.subtitle)}</text>
<text x="${x.time}" y="74" class="col">Time</text><text x="${x.name}" y="74" class="col">Destination</text>
<text x="${x.track + 20}" y="74" class="col" text-anchor="middle">Track</text><text x="${W - 24}" y="74" class="col" text-anchor="end">Status</text>`;
  const foot = cfg.footer ? `<text x="${W - 24}" y="${H - 12}" class="col" text-anchor="end">${esc(cfg.footer)}</text>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="bt bd">
<title id="bt">${esc(cfg.title)} board</title>
<desc id="bd">${esc(cfg.rows.map((r) => `${r.time} ${r.name}: ${r.sub}. ${r.status}`).join(". "))}</desc>
<style>
text{font-family:${MONO}}
.t,.x{font-size:18px;font-weight:700;text-anchor:middle}
.sub{font:13px ${SANS};fill:#9aa0aa}
.h{font:700 26px ${SANS};fill:#fff}
.hs{font:600 15px ${SANS};fill:#ffd23f}
.col{font:600 12px ${SANS};fill:#6b7280}
.trk{font:700 18px ${SANS};fill:#f2f2f2}
.st{font:700 17px ${SANS}}
.t{transform-box:fill-box;transform-origin:center}
@keyframes flip{0%{opacity:0;transform:scaleY(0)}60%{opacity:1;transform:scaleY(1.15)}100%{opacity:1;transform:scaleY(1)}}
@keyframes hide{to{opacity:0}}
@keyframes fade{from{opacity:0}to{opacity:1}}
${css.join("\n")}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.x{display:none}}
</style>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="12" fill="#101114" stroke="#2a2c33"/>
${head}
${out.join("\n")}
${foot}
</svg>
`;
}


// ---------- four hats ----------
function hats(list) {
  const gap = 16, cw = (W - gap) / 2, ch = 202;
  const H = ch * 2 + gap;
  const icons = {
    code: (c) => `<path d="M15 13l-6 7 6 7M25 13l6 7-6 7M22 11l-4 18" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
    team: (c) => `<g fill="${c}"><circle cx="20" cy="13" r="4.5"/><circle cx="11" cy="17" r="3.5" opacity=".7"/><circle cx="29" cy="17" r="3.5" opacity=".7"/><path d="M12 30a8 8 0 0 1 16 0z"/><path d="M4 30a7 6 0 0 1 11-5 10 10 0 0 0-3 5zM36 30a7 6 0 0 0-11-5 10 10 0 0 1 3 5z" opacity=".7"/></g>`,
    target: (c) => `<g fill="none" stroke="${c}" stroke-width="2.4"><circle cx="20" cy="20" r="11"/><circle cx="20" cy="20" r="5.5"/></g><circle cx="20" cy="20" r="2" fill="${c}"/>`,
    spark: (c) => `<path d="M20 7c1.2 7 5.8 11.8 13 13-7.2 1.2-11.8 6-13 13-1.2-7-5.8-11.8-13-13 7.2-1.2 11.8-6 13-13z" fill="${c}"/>`,
  };
  const css = [];
  const cards = list.map((h, i) => {
    const x = (i % 2) * (cw + gap), y = Math.floor(i / 2) * (ch + gap);
    css.push(`.h${i}{animation:rise .5s ${r2(0.15 + i * 0.15)}s both}`);
    const items = h.items
      .map((t, k) => `<circle cx="28" cy="${126 + k * 26 - 5}" r="3" fill="${h.color}"/><text x="40" y="${126 + k * 26}" class="it">${esc(t)}</text>`)
      .join("");
    return `<g transform="translate(${x} ${y})"><g class="h${i}">
<rect x=".5" y=".5" width="${cw - 1}" height="${ch - 1}" rx="16" fill="#161b22" stroke="#30363d"/>
<rect x="22" y="22" width="40" height="40" rx="11" fill="${h.color}" fill-opacity=".14"/>
<g transform="translate(22 22)">${icons[h.icon](h.color)}</g>
<text x="76" y="40" class="ti">${esc(h.title)}</text>
<text x="76" y="60" class="in">${esc(h.intro)}</text>
<path d="M22 92h${cw - 44}" stroke="#30363d"/>
${items}</g></g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="ht hd">
<title id="ht">One engineer, four hats</title>
<desc id="hd">${esc(list.map((h) => `${h.title}: ${h.intro}. ${h.items.join("; ")}`).join(". "))}</desc>
<style>
text{font-family:${SANS}}
.ti{font-size:20px;font-weight:700;fill:#f0f6fc}
.in{font-size:14px;fill:#8d96a0}
.it{font-size:15px;fill:#e6edf3}
@keyframes rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
${css.join("\n")}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
${cards.join("\n")}
</svg>
`;
}

const files = {
  "assets/hats.svg": hats(data.hats),
  "assets/terminal.svg": terminal(data.terminal, data.departures.rows),
  "assets/arrivals.svg": board(data.arrivals, 7),
  "assets/departures.svg": board(data.departures, 11),
};
for (const [p, svg] of Object.entries(files)) {
  await writeFile(new URL(p, root), svg);
  console.log(`wrote ${p} (${(svg.length / 1024).toFixed(1)} KB)`);
}
