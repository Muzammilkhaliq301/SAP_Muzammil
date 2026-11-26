import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import PageContent from "@/components/PageContent";
import { getPage, getPageMeta, pageKeys, slugFromSegments } from "@/data/pages";

type Props = {
  params: Promise<{ slug: string[] }>;
};

// Page bodies are read from disk on demand, so these routes intentionally
// block instead of being validated as instant navigations.
export const instant = false;

export function generateStaticParams() {
  return pageKeys
    .filter((key) => key !== "index")
    .map((key) => ({ slug: key.split("/") }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const meta = getPageMeta(slugFromSegments(slug));
  if (!meta) return { title: "Not found | SAP" };
  return {
    title: meta.title,
    description: meta.description,
  };
}

export default async function SitePageRoute({ params }: Props) {
  const { slug } = await params;
  const key = slugFromSegments(slug);
  const page = await getPage(key);
  if (!page) {
    // A MENA link whose page only exists as the global version locally.
    const global = key.startsWith("mena/") ? key.slice(5) : null;
    if (global && getPageMeta(global)) redirect(`/${global}`);
    // Any other sap.com page that isn't part of the local clone: open the
    // live page instead of a dead end (files like .js/.png stay 404s).
    if (/^[\w][\w/.-]*$/.test(key) && !/\.[a-z0-9]{2,4}$/i.test(key)) {
      redirect(`https://www.sap.com/${key}.html`);
    }
    notFound();
  }
  return <PageContent page={page} slug={key} />;
}
