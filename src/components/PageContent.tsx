import ClientCapturedContent from "@/components/ClientCapturedContent";
import type { SitePage } from "@/data/pages";

// Captures of pages.community.sap.com serialize their web-component shadow
// trees as <template shadowrootmode> elements. The HTML parser expands those
// while loading the server HTML, but React hydrates the unexpanded client tree,
// which reports a mismatch and regenerates the page. Insert those captures after
// hydration instead; ShadowRootHydrator then attaches the shadow roots.
const HAS_DECLARATIVE_SHADOW_DOM = /<template\b[^>]*\b(?:data-)?shadowrootmode=/i;

// `slug` adds a per-page class (e.g. "page-mena-products") so CSS that
// reproduces SAP's per-page runtime layout can be scoped to that page.
export default function PageContent({ page, slug }: { page: SitePage; slug?: string }) {
  const pageClass = slug ? ` page-${slug.replace(/\//g, "-")}` : "";
  const communityClass =
    slug === "community" || slug?.startsWith("community/") || slug?.startsWith("t5/")
      ? " page-community"
      : "";
  const className = `captured-page${communityClass}${pageClass}`;

  if (HAS_DECLARATIVE_SHADOW_DOM.test(page.body)) {
    return <ClientCapturedContent html={page.body} className={className} />;
  }

  return (
    <div
      className={className}
      // CapturedRuntimeEnhancer swaps sap.com's responsive classes on this
      // markup (e.g. Flyout__square on narrow viewports), and it can run before
      // React hydrates a streamed page segment. That is expected, so the
      // outer container must not report an innerHTML mismatch for it.
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: page.body }}
    />
  );
}
