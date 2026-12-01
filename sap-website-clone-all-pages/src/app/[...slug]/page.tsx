import type { Metadata } from "next";
import { notFound } from "next/navigation";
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
  if (!page) notFound();
  return <PageContent page={page} slug={key} />;
}
