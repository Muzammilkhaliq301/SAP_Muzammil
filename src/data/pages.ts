import { readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife } from "next/cache";
import manifest from "../../content/manifest.json";

// Page metadata lives in content/manifest.json (small, bundled).
// Page bodies live in content/pages/<slug>.html and are read on demand,
// so no route ever loads the full captured site into memory.
// Both are produced by scripts/import-pages.mjs (see scripts/lib/page-store.mjs).

export type PageMeta = {
  title: string;
  description: string;
};

export type SitePage = PageMeta & {
  body: string;
};

const pageManifest: Record<string, PageMeta> = manifest;
const pagesDir = path.join(process.cwd(), "content", "pages");

export const pageKeys = Object.keys(pageManifest);

export function slugFromSegments(segments: string[]): string {
  return segments.join("/");
}

export function getPageMeta(slug: string): PageMeta | undefined {
  return Object.hasOwn(pageManifest, slug) ? pageManifest[slug] : undefined;
}

export async function getPage(slug: string): Promise<SitePage | undefined> {
  "use cache";
  cacheLife("max");

  // Only slugs listed in the manifest are read, which also rules out
  // path traversal through crafted URL segments.
  const meta = getPageMeta(slug);
  if (!meta) return undefined;

  const body = await readFile(path.join(pagesDir, `${slug}.html`), "utf8");
  return { ...meta, body };
}

const isLiveCapture = (page: SitePage | undefined) => !!page?.body.includes('class="captured-body');

/**
 * Some country sites exist twice: an older scrape at `/canada` and a fresh
 * live capture at `/canada/index` (the URL sap.com itself uses). Serve the
 * live capture for both URLs whenever the plain one is the older copy.
 */
export async function getBestPage(slug: string): Promise<SitePage | undefined> {
  const page = await getPage(slug);
  if (slug.endsWith("/index") || isLiveCapture(page)) return page;
  const indexPage = await getPage(`${slug}/index`);
  if (isLiveCapture(indexPage)) return indexPage;
  return page ?? indexPage;
}
