import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright-core';

// Fixes the SAP "content" pages that are really the learning.sap.com Next.js
// microfrontend: their CSS/images live on learning.sap.com (the captured
// pages point at training.sap.com/_next which 404s), and custom elements stay
// visibility:hidden without JS hydration. Also captures the two real
// learning.sap.com pages locally.

const chromePath = process.platform === 'win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
  : '/usr/bin/google-chrome';

const PAGES_DIR = path.resolve(process.cwd(), 'public/captured/training/pages');
const ASSETS_DIR = path.resolve(process.cwd(), 'public/captured/training/assets/learning');
const ASSETS_ROUTE = '/captured/training/assets/learning';
const CONCURRENCY = 10;

const MICROFRONTEND_PAGES = [
  'content/sap-training-technology',
  'content/sap-fico-training-overview',
  'content/sap-logistic-supply-chain',
  'content/sap-successfactors-hr-training-and-certification',
  'content/sap-network-spend-management',
  'content/sap-cx-training-and-certification',
  'certifications',
  'get-certified',
  'certification/validity',
];

const LEARNING_PAGES = [
  ['https://learning.sap.com/certifications', 'learning/certifications'],
  ['https://learning.sap.com/get-certified', 'learning/get-certified'],
];

function assetName(url, contentType) {
  const u = new URL(url);
  const base = u.pathname.replace(/^\/+/, '').replace(/\//g, '_') || 'index';
  const hasQuery = u.search.length > 1;
  const hash = hasQuery ? '-' + crypto.createHash('md5').update(u.search).digest('hex').slice(0, 8) : '';
  let ext = path.extname(base);
  if (!ext || hasQuery) {
    const ct = (contentType || '').split(';')[0];
    const map = { 'text/css': '.css', 'image/svg+xml': '.svg', 'image/webp': '.webp', 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'font/woff2': '.woff2', 'font/woff': '.woff', 'video/mp4': '.mp4' };
    ext = map[ct] || ext || '.bin';
  }
  return `${base.replace(/\.[a-z0-9]+$/i, '')}${hash}${ext}`;
}

async function download(url) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: '*/*' } });
    if (!res.ok) return { url, status: `http ${res.status}` };
    const ct = res.headers.get('content-type') || '';
    const buf = Buffer.from(await res.arrayBuffer());
    const name = assetName(url, ct);
    const dest = path.join(ASSETS_DIR, name);
    fs.mkdirSync(ASSETS_DIR, { recursive: true });
    fs.writeFileSync(dest, buf);
    return { url, status: 'ok', name, isCss: ct.includes('css') || name.endsWith('.css') };
  } catch (err) {
    return { url, status: `error ${String(err).slice(0, 80)}` };
  }
}

function collectUrls(html) {
  const urls = new Set();
  const re = /(?:href|src|poster)="(https?:\/\/[^"]+)"|url\((['"]?)(https?:\/\/[^'")]+)\2\)/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const u = m[1] || m[3];
    if (!u) continue;
    try {
      const p = new URL(u);
      const host = p.hostname;
      if (host === 'learning.sap.com' && p.pathname.startsWith('/_next/')) urls.add(u);
      else if (host === 'training.sap.com' && p.pathname.startsWith('/_next/')) urls.add(u.replace('training.sap.com', 'learning.sap.com'));
      else if (host.endsWith('contentstack.com')) urls.add(u);
      else if (host === 'learning.sap.com' && /\.(woff2?|ttf|otf|mp4|webm|svg|png|jpe?g|webp)(\?|$)/i.test(p.pathname)) urls.add(u);
    } catch { /* ignore */ }
  }
  return [...urls];
}

async function pool(items, worker) {
  const queue = [...items];
  const results = [];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length) results.push(await worker(queue.shift()));
  }));
  return results;
}

async function localizeCss(result, urlMap) {
  // Rewrite url(...) inside a downloaded CSS file; download nested assets.
  const file = path.join(ASSETS_DIR, result.name);
  let css = fs.readFileSync(file, 'utf8');
  const cssUrl = result.url;
  const re = /url\((['"]?)([^'")]+)\1\)/g;
  const nested = new Map();
  let m;
  while ((m = re.exec(css)) !== null) {
    const raw = m[2];
    if (raw.startsWith('data:') || raw.startsWith('/captured/')) continue;
    let abs;
    try { abs = new URL(raw, cssUrl).href; } catch { continue; }
    if (!/^https?:\/\//.test(abs)) continue;
    nested.set(raw, abs);
  }
  for (const [raw, abs] of nested) {
    let local = urlMap.get(abs);
    if (!local) {
      const r = await download(abs);
      if (r.status !== 'ok') continue;
      local = `${ASSETS_ROUTE}/${r.name}`;
      urlMap.set(abs, local);
    }
    css = css.split(`url(${raw})`).join(`url(${local})`).split(`url("${raw}")`).join(`url("${local}")`).split(`url('${raw}')`).join(`url('${local}')`);
  }
  fs.writeFileSync(file, css, 'utf8');
}

async function processPage(slug) {
  const file = path.join(PAGES_DIR, `${slug}.html`);
  if (!fs.existsSync(file)) { console.log('missing page', slug); return; }
  let html = fs.readFileSync(file, 'utf8');

  // Point training.sap.com/_next refs at learning.sap.com before collecting.
  html = html.split('https://training.sap.com/_next/').join('https://learning.sap.com/_next/');
  // Root-relative /_next refs (learning.sap.com pages) -> absolute.
  html = html.replace(/(href|src|poster)="\/_next\//g, '$1="https://learning.sap.com/_next/');

  const urls = collectUrls(html);
  const results = await pool(urls, download);
  const urlMap = new Map();
  let ok = 0, fail = 0;
  for (const r of results) {
    if (r.status === 'ok') { ok++; urlMap.set(r.url, `${ASSETS_ROUTE}/${r.name}`); }
    else fail++;
  }

  // Localize nested assets inside downloaded CSS.
  for (const r of results.filter((r) => r.status === 'ok' && r.isCss)) {
    await localizeCss(r, urlMap);
  }

  // Rewrite page references (longest first).
  for (const [remote, local] of [...urlMap.entries()].sort((a, b) => b[0].length - a[0].length)) {
    html = html.split(remote).join(local);
  }
  // Also rewrite any remaining training.sap.com/_next form of mapped URLs.
  for (const [remote, local] of [...urlMap.entries()].sort((a, b) => b[0].length - a[0].length)) {
    const alt = remote.replace('learning.sap.com', 'training.sap.com');
    if (html.includes(alt)) html = html.split(alt).join(local);
  }

  // Custom elements stay visibility:hidden without JS hydration — override.
  const hiddenRule = html.match(/([a-z0-9-]*ds-[a-z0-9-]*(?:,[a-z0-9-]*ds-[a-z0-9-]*)*)\{visibility:hidden\}/i);
  if (hiddenRule) {
    html = html.replace('</head>', `<style>${hiddenRule[1]}{visibility:inherit !important}</style></head>`);
  }

  fs.writeFileSync(file, html, 'utf8');
  console.log(`${slug}: ${ok} assets localized, ${fail} failed`);
}

async function captureLearningPage(url, slug) {
  const browser = await chromium.launch({ headless: true, executablePath: chromePath });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForTimeout(3000);
    await page.evaluate(async () => {
      const h = document.documentElement.scrollHeight;
      for (let y = 0; y < h; y += 800) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(1000);
    const result = await page.evaluate(() => {
      const collectShadowRoots = (node) => {
        const roots = [];
        const walk = (n) => {
          for (const c of n.querySelectorAll('*')) {
            if (c.shadowRoot) { roots.push(c.shadowRoot); walk(c.shadowRoot); }
          }
        };
        if (node.shadowRoot) { roots.push(node.shadowRoot); walk(node.shadowRoot); }
        walk(node);
        return roots;
      };
      const allRoots = collectShadowRoots(document.documentElement);
      const bodyRoots = collectShadowRoots(document.body);
      // Inline adoptedStyleSheets so shadow-DOM components keep their styling.
      for (const root of allRoots) {
        for (const sheet of [...(root.adoptedStyleSheets || [])].reverse()) {
          let css = '';
          try { css = [...sheet.cssRules].map((r) => r.cssText).join('\n'); } catch { /* cross-origin */ }
          if (!css) continue;
          const style = document.createElement('style');
          style.textContent = css;
          root.prepend(style);
        }
      }
      const title = document.title;
      const description = document.querySelector('meta[name="description"]')?.content || '';
      const headLinks = [];
      for (const el of document.head.querySelectorAll('link[rel="stylesheet"], style')) headLinks.push(el.outerHTML);
      document.querySelectorAll('script').forEach((s) => s.remove());
      document.querySelectorAll('noscript').forEach((s) => s.remove());
      return { title, description, headLinks, bodyHtml: document.body.getHTML({ shadowRoots: bodyRoots }), bodyAttrs: document.body.outerHTML.match(/<body([^>]*)>/)?.[1] || '' };
    });
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const full = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(result.title)}</title>
  <meta name="description" content="${esc(result.description)}">
  ${result.headLinks.join('\n')}
</head>
<body${result.bodyAttrs}>
  ${result.bodyHtml}
</body>
</html>`;
    const file = path.join(PAGES_DIR, `${slug}.html`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, full, 'utf8');
    console.log('captured', slug);
  } finally {
    await browser.close();
  }
}

(async () => {
  // 1. Capture the two real learning.sap.com pages.
  for (const [url, slug] of LEARNING_PAGES) {
    await captureLearningPage(url, slug);
  }

  // 2. Localize assets on the 6 microfrontend pages + 2 new pages.
  for (const slug of [...MICROFRONTEND_PAGES, ...LEARNING_PAGES.map(([, s]) => s)]) {
    await processPage(slug);
  }

  // 3. Point links to learning.sap.com/certifications|get-certified at the local copies.
  const linkRewrites = [
    ['https://learning.sap.com/certifications', '/learning/certifications'],
    ['https://learning.sap.com/get-certified', '/learning/get-certified'],
  ];
  const allFiles = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (e.name.endsWith('.html')) allFiles.push(f); } };
  walk(PAGES_DIR);
  let touched = 0;
  for (const file of allFiles) {
    let html = fs.readFileSync(file, 'utf8');
    const orig = html;
    for (const [remote, local] of linkRewrites) {
      html = html.split(`href="${remote}"`).join(`href="${local}"`);
    }
    if (html !== orig) { fs.writeFileSync(file, html, 'utf8'); touched++; }
  }
  console.log(`learning.sap.com links localized in ${touched} pages`);
  console.log('Done.');
})();
