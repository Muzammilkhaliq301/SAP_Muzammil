import type { SitePage } from "@/data/pages";

// `slug` adds a per-page class (e.g. "page-mena-products") so CSS that
// reproduces SAP's per-page runtime layout can be scoped to that page.
export default function PageContent({ page, slug }: { page: SitePage; slug?: string }) {
  const pageClass = slug ? ` page-${slug.replace(/\//g, "-")}` : "";
  return (
    <div className={`captured-page${pageClass}`} dangerouslySetInnerHTML={{ __html: page.body }} />
  );
}
