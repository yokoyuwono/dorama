import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DemoFlow } from "@/components/demo/DemoFlow";
import { DEMOS, getDemo } from "@/components/demo/data";

export function generateStaticParams() {
  return DEMOS.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const demo = getDemo((await params).slug);
  return { title: demo ? `Contoh: ${demo.brief.productName}` : "Contoh Hasil" };
}

/** Demo walkthrough with pre-rendered files (no upload, payment or render). */
export default async function DemoPage({ params }: { params: Promise<{ slug: string }> }) {
  const demo = getDemo((await params).slug);
  if (!demo) notFound();
  return <DemoFlow key={demo.slug} demo={demo} />;
}
