#!/usr/bin/env node
/**
 * Saves the no-login demo as plain files in demo-out/, ready for Firebase Hosting.
 *
 *   NEXT_PUBLIC_DEMO=1 pnpm exec next build      (the demo build: sample data, no database)
 *   node scripts/demo-export.mjs                 (this script)
 *
 * It starts that build on this machine, opens every page a visitor can reach
 * from the demo's start page by following the links, and writes each one as an
 * .html file. Pages whose address has a "?…" part are saved under a name made
 * from it (src/demo/paths.ts); the script in each page (src/demo/layer.tsx)
 * opens them by that name. Nothing here talks to Supabase, Facebook or any
 * other service: the demo build answers everything from src/demo/data.json.
 *
 * SITE_URL is the address the demo will be served from (https://<project>.web.app).
 * Pages print it in share links, so set it when building for real.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { staticPath } = await import("../src/demo/paths.ts");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "demo-out");
const PORT = Number(process.env.DEMO_PORT ?? 4310);
const BASE = `http://127.0.0.1:${PORT}`;
const SITE = (process.env.SITE_URL ?? "").replace(/\/+$/, "");
const START = ["/", "/app", "/app/marketing", "/admin", "/properties", "/plans", "/get-app", "/privacy", "/login", "/signup"];
/** Stop here rather than write an endless site if a page ever links to ever-new addresses. */
const MAX_PAGES = 1500;
/** At most this many "?…" versions of one page (filters and tabs multiply quickly). */
const MAX_VERSIONS = 60;
/** Not pages of the demo: server routes, sign-in callbacks, build files. */
const SKIP = [/^\/api\//, /^\/auth\//, /^\/_next\//, /^\/__\//];
const hasExtension = (p) => /\.[a-z0-9]{2,11}$/i.test(p);

if (!existsSync(path.join(ROOT, ".next", "BUILD_ID"))) {
  console.error("No build found. Run this first:  pnpm demo:build");
  process.exit(1);
}
const BUILD_ID = (await readFile(path.join(ROOT, ".next", "BUILD_ID"), "utf8")).trim();

// ---------------------------------------------------------------------------
// Start the demo build
// ---------------------------------------------------------------------------

const env = { ...process.env, NEXT_PUBLIC_DEMO: "1", ANTHROPIC_API_KEY: "demo", PORT: String(PORT) };
// Belt and braces: even on a machine that has the real settings, the demo server gets none of them.
for (const key of Object.keys(env)) if (/SUPABASE|META_|GOOGLE_|RESEND|SMTP|TOKEN_ENCRYPTION|CRON_SECRET|TWILIO|SEMAPHORE/.test(key)) delete env[key];
const server = spawn("pnpm", ["exec", "next", "start", "-p", String(PORT), "-H", "127.0.0.1"], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
let serverLog = "";
server.stdout.on("data", (d) => (serverLog += d));
server.stderr.on("data", (d) => (serverLog += d));
const stop = () => server.kill("SIGTERM");
process.on("exit", stop);

const publicHost = SITE ? new URL(SITE).host : null;
const get = (url) =>
  fetch(BASE + url, {
    redirect: "manual",
    // Pages that print their own address (share links) print the demo's public one.
    headers: publicHost ? { "x-forwarded-host": publicHost, "x-forwarded-proto": "https" } : {},
    signal: AbortSignal.timeout(60_000),
  });

async function ready() {
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null) break;
    try {
      const res = await get("/");
      if (res.status < 500) return res.text();
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.error(`The demo build didn't start.\n${serverLog.slice(-2000)}`);
  process.exit(1);
}
const home = await ready();
if (!home.includes('id="demo-toast"')) {
  console.error("The build in .next is the real app, not the demo. Build it with NEXT_PUBLIC_DEMO=1 first.");
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Follow the links
// ---------------------------------------------------------------------------

const unescape = (s) => s.replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
/** The page address inside this site that a link points at, or null for anything else. */
function internal(href, from) {
  let url;
  try {
    url = new URL(unescape(href), BASE + from);
  } catch {
    return null;
  }
  if (url.origin !== BASE && url.origin !== SITE) return null;
  if (SKIP.some((re) => re.test(url.pathname)) || hasExtension(url.pathname)) return null;
  url.searchParams.delete("_rsc");
  return url.pathname + url.search;
}

const pages = new Map(); // address -> html
const redirects = new Map(); // address -> address
const skipped = [];
const versions = new Map(); // pathname -> how many "?…" versions are queued
const queued = new Set(START);
const queue = [...START];
let failed = 0;

function enqueue(address) {
  if (queued.has(address)) return;
  const [pathname, search] = address.split("?");
  if (search) {
    const n = versions.get(pathname) ?? 0;
    if (n >= MAX_VERSIONS) return;
    versions.set(pathname, n + 1);
  }
  queued.add(address);
  queue.push(address);
}

while (queue.length && pages.size < MAX_PAGES) {
  const batch = queue.splice(0, 6);
  await Promise.all(
    batch.map(async (address) => {
      let res;
      try {
        res = await get(address);
      } catch (e) {
        failed++;
        skipped.push(`${address}  (${e.name})`);
        return;
      }
      if (res.status >= 300 && res.status < 400) {
        const to = internal(res.headers.get("location") ?? "", address);
        if (to && to !== address) {
          redirects.set(address, to);
          enqueue(to);
        } else skipped.push(`${address}  (sends the visitor to ${res.headers.get("location")})`);
        return;
      }
      const type = res.headers.get("content-type") ?? "";
      if (res.status !== 200 || !type.includes("text/html")) {
        // A 404 is fine (a link to something the sample data doesn't have); a 500 is a broken page.
        if (res.status >= 500) failed++;
        skipped.push(`${address}  (${res.status} ${type.split(";")[0]})`);
        return;
      }
      const html = await res.text();
      pages.set(address, html);
      for (const m of html.matchAll(/<a\b[^>]*?\shref="([^"#][^"]*)"/g)) {
        const to = internal(m[1].split("#")[0], address);
        if (to) enqueue(to);
      }
    }),
  );
}

// ---------------------------------------------------------------------------
// Write the files
// ---------------------------------------------------------------------------

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
await cp(path.join(ROOT, "public"), OUT, { recursive: true });
await cp(path.join(ROOT, ".next", "static"), path.join(OUT, "_next", "static"), { recursive: true });

const fileOf = (address) => {
  const [pathname, search = ""] = address.split("?");
  const p = staticPath(pathname, search);
  return { web: p, file: path.join(OUT, p === "/" ? "index.html" : `${p}.html`) };
};
const inScript = (value) => JSON.stringify(value).replace(/</g, "\\u003c");
const written = [];
let bytes = 0;
let localLinks = 0;

for (const [address, raw] of pages) {
  let html = raw;
  // Nothing in the files should point back at the machine that made them.
  localLinks += html.split(BASE).length - 1;
  html = html.split(BASE).join(SITE);
  // The build's id, which the page script needs to answer the app's own calls (src/demo/layer.tsx). A page saved
  // under a name of its own also puts its real address back before the app starts, so it shows the right tab or chat.
  const before = address.includes("?") ? `window.__demoQ=1;history.replaceState(null,"",${inScript(address)}+location.hash);` : "";
  html = html.replace(/<head[^>]*>/, (head) => `${head}<script>window.__demoBuild=${inScript(BUILD_ID)};${before}</script>`);
  const { web, file } = fileOf(address);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, html);
  written.push(web);
  bytes += Buffer.byteLength(html);
}
for (const [from, to] of redirects) {
  const { web, file } = fileOf(from);
  if (pages.has(from)) continue;
  const target = fileOf(to).web;
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>MyHomeSeller demo</title><meta http-equiv="refresh" content="0;url=${target}"><script>location.replace(${inScript(target)})</script>`);
  written.push(web);
}

// Files the pages ask for that aren't in public/ or the build (the app icon, drawn by the app itself).
const assets = new Set();
for (const html of pages.values()) for (const m of html.matchAll(/(?:href|src)="(\/(?!_next\/|\/)[^"?#]+\.(?:png|jpe?g|webp|svg|ico|gif|woff2?))(?:\?[^"]*)?"/g)) assets.add(m[1]);
for (const asset of assets) {
  const file = path.join(OUT, decodeURIComponent(asset));
  if (existsSync(file)) continue;
  const res = await get(asset).catch(() => null);
  if (res?.status === 200) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
  } else skipped.push(`${asset}  (file not found)`);
}

await writeFile(path.join(OUT, "demo-pages.json"), JSON.stringify(written.sort()));
await writeFile(
  path.join(OUT, "404.html"),
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Not part of the demo · MyHomeSeller</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f9ff;color:#0b1736;font:16px/1.5 system-ui,sans-serif}main{max-width:26rem;padding:2rem;text-align:center}h1{font-size:1.6rem;margin:0 0 .5rem}p{margin:0 0 1.5rem;color:#51607f}a{display:inline-block;background:#1565e6;color:#fff;font-weight:700;text-decoration:none;padding:.7rem 1.4rem;border-radius:999px}</style></head>
<body><main><h1>This page isn't part of the demo</h1><p>The demo holds the screens of one sample business. Start again from the demo's first page.</p><a href="/">Demo home</a></main></body></html>`,
);

stop();

async function folderSize(dir) {
  let total = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    total += entry.isDirectory() ? await folderSize(full) : (await stat(full)).size;
  }
  return total;
}
const mb = (n) => `${(n / 1_048_576).toFixed(1)} MB`;
const withQuery = [...pages.keys()].filter((a) => a.includes("?")).length;
console.log(`Saved ${pages.size} pages (${withQuery} of them "?…" versions) and ${redirects.size} redirects to demo-out/`);
console.log(`Pages ${mb(bytes)}, whole folder ${mb(await folderSize(OUT))}`);
if (localLinks) console.log(`Replaced ${localLinks} links to this machine with ${SITE || "site-relative ones"}`);
if (queue.length) console.log(`Stopped at ${MAX_PAGES} pages with ${queue.length} more linked.`);
if (skipped.length) console.log(`Left out (${skipped.length}):\n  ${skipped.sort().join("\n  ")}`);
if (failed || !pages.has("/app")) {
  console.error(`\n${failed} page(s) failed to load. The demo was not saved cleanly; fix them before deploying.\n${serverLog.slice(-3000)}`);
  process.exit(1);
}
