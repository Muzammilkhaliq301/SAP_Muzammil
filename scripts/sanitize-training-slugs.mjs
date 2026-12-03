import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// One-off repair: captured page slugs taken from raw sitemap URLs contain
// characters that are unsafe for the filesystem and for Next.js route
// sources (spaces, +, %XX, &gt;, CJK). Rename those files to safe slugs and
// update every link in every captured page to match.

const PAGES_DIR = path.resolve(process.cwd(), 'public/captured/training/pages');

function sanitizeSlug(slug) {
  let s = slug;
  try { s = decodeURIComponent(s); } catch { /* keep raw */ }
  s = s.replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
  s = s.replace(/[^A-Za-z0-9._/-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-|-$/g, '');
  return s || 'index';
}

function listSlugs() {
  const slugs = [];
  const walk = (dir, prefix) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(path.join(dir, e.name), `${prefix}${e.name}/`);
      else if (e.name.endsWith('.html')) slugs.push(prefix + e.name.replace(/\.html$/i, ''));
    }
  };
  walk(PAGES_DIR, '');
  return slugs;
}

const slugs = listSlugs();
const taken = new Set(slugs);
const renames = new Map(); // old slug -> new slug

for (const slug of slugs) {
  const clean = sanitizeSlug(slug);
  if (clean === slug) continue;
  let target = clean;
  if (taken.has(target)) {
    target = `${clean}-${crypto.createHash('md5').update(slug).digest('hex').slice(0, 6)}`;
  }
  taken.add(target);
  renames.set(slug, target);
}

console.log(`${renames.size} files to rename`);

// Rename files (longest first so nested paths move before parents matter).
for (const [oldSlug, newSlug] of [...renames.entries()].sort((a, b) => b[0].length - a[0].length)) {
  const oldFile = path.join(PAGES_DIR, `${oldSlug}.html`);
  const newFile = path.join(PAGES_DIR, `${newSlug}.html`);
  if (!fs.existsSync(oldFile)) continue;
  fs.mkdirSync(path.dirname(newFile), { recursive: true });
  fs.renameSync(oldFile, newFile);
}

// Remove now-empty directories.
const prune = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      const full = path.join(dir, e.name);
      prune(full);
      if (fs.readdirSync(full).length === 0) fs.rmdirSync(full);
    }
  }
};
prune(PAGES_DIR);

// Rewrite links in every captured page. Links were written as "/<slug>" or
// "/<slug>?..." / "/<slug>#..." — match the slug followed by a delimiter.
function listHtmlFiles() {
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith('.html')) files.push(full);
    }
  };
  walk(PAGES_DIR);
  return files;
}

const entries = [...renames.entries()].sort((a, b) => b[0].length - a[0].length);
let touched = 0;
for (const file of listHtmlFiles()) {
  let html = fs.readFileSync(file, 'utf8');
  let changed = false;
  for (const [oldSlug, newSlug] of entries) {
    for (const [from, to] of [
      [`"/${oldSlug}"`, `"/${newSlug}"`],
      [`"/${oldSlug}?`, `"/${newSlug}?`],
      [`"/${oldSlug}#`, `"/${newSlug}#`],
    ]) {
      if (html.includes(from)) {
        html = html.split(from).join(to);
        changed = true;
      }
    }
  }
  if (changed) {
    fs.writeFileSync(file, html, 'utf8');
    touched += 1;
  }
}

console.log(`Renamed ${renames.size} files, updated links in ${touched} pages`);
