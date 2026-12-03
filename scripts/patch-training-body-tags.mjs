import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// The static-page template wrote a bare <body>, but SAP's CSS scopes most
// rules under body classes (e.g. .course-page). This pass fetches each
// page's raw HTML, reads the real <body> attributes, and patches the
// captured files.

const SITE = 'https://training.sap.com';
const SITEMAP_URL = `${SITE}/sitemap/sitemap.xml`;
const PAGES_DIR = path.resolve(process.cwd(), 'public/captured/training/pages');
const CONCURRENCY = 12;

function slugFromUrl(url) {
  const u = new URL(url);
  let p = u.pathname.replace(/^\/|\/$/g, '');
  p = p.replace(/\.html$/i, '');
  p = p || 'index';
  try { p = decodeURIComponent(p); } catch { /* keep raw */ }
  p = p.replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
  p = p.replace(/[^A-Za-z0-9._/-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-|-$/g, '') || 'index';
  if (p.length > 250) {
    const hash = crypto.createHash('md5').update(p).digest('hex').slice(0, 10);
    p = `${p.slice(0, 100)}-${hash}`;
  }
  return p;
}

async function fetchSitemapUrls() {
  const res = await fetch(SITEMAP_URL);
  const xml = await res.text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => m[1].trim()
      .replace(/&gt;/g, '>')
      .replace(/&lt;/g, '<')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&'));
}

function patchFile(slug, bodyTag) {
  const file = path.join(PAGES_DIR, `${slug}.html`);
  if (!fs.existsSync(file)) return false;
  let html = fs.readFileSync(file, 'utf8');
  if (!html.includes('<body>')) return false; // already patched or custom
  html = html.replace('<body>', bodyTag);
  fs.writeFileSync(file, html, 'utf8');
  return true;
}

(async () => {
  const urls = await fetchSitemapUrls();
  // Extra pages captured outside the sitemap.
  urls.push(`${SITE}/training-locations`);
  console.log(`Patching body tags for ${urls.length} URLs...`);

  let patched = 0, missing = 0, noBody = 0, failed = 0, done = 0;
  const queue = [...urls];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length > 0) {
      const url = queue.shift();
      try {
        const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, redirect: 'follow' });
        const html = await res.text();
        const m = html.match(/<body([^>]*)>/i);
        if (!m) { noBody += 1; continue; }
        const bodyTag = `<body${m[1]}>`;
        const slugs = new Set([slugFromUrl(url)]);
        if (res.url && res.url !== url) slugs.add(slugFromUrl(res.url));
        let any = false;
        for (const slug of slugs) {
          if (patchFile(slug, bodyTag)) any = true;
        }
        if (any) patched += 1; else missing += 1;
      } catch {
        failed += 1;
      }
      done += 1;
      if (done % 200 === 0) console.log(`  ${done}/${urls.length} (patched ${patched})`);
    }
  }));

  console.log(`Done. patched=${patched} no-local-file=${missing} no-body-tag=${noBody} fetch-failed=${failed}`);
})();
