import type { Metadata } from "next";
import { AutopilotStudio } from "@/components/admin/AutopilotStudio";

export const metadata: Metadata = { title: "Autopilot" };

export default function AdminAutopilotPage() {
  return <AutopilotStudio />;
}
