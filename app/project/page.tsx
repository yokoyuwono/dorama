import type { Metadata } from "next";
import { ProjectList } from "@/components/project/ProjectList";

export const metadata: Metadata = {
  title: "Proyek Saya",
  description: "Daftar video & foto iklan UGC yang sudah kamu render di KilatAds AI.",
};

export default function ProjectsPage() {
  return <ProjectList />;
}
