import type { Metadata } from "next";
import { PreviewView } from "@/components/preview/PreviewView";

export const metadata: Metadata = {
  title: "Hasil Preview Gratis",
  robots: { index: false },
};

export default async function PreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { id } = await params;
  const { mode } = await searchParams;
  return <PreviewView key={id} id={id} initialMode={mode === "image" ? "image" : "video"} />;
}
