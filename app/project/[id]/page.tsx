import type { Metadata } from "next";
import { ProjectView } from "@/components/project/ProjectView";

export const metadata: Metadata = {
  title: "Video Render & Hasil MP4",
  description: "Pantau progres render dan download video iklan UGC 9:16 tanpa watermark.",
  robots: { index: false },
};

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // key: reset all client state when navigating between projects (e.g. after "Coba Render Lagi")
  return <ProjectView key={id} id={id} />;
}
