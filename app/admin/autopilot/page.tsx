import type { Metadata } from "next";
import { AutopilotStudio } from "@/components/admin/AutopilotStudio";
import { PayoutPanel } from "@/components/admin/PayoutPanel";

export const metadata: Metadata = {
  title: "Admin Autopilot",
  robots: { index: false, follow: false },
};

export default function AdminAutopilotPage() {
  return (
    <>
      <AutopilotStudio />
      <PayoutPanel />
    </>
  );
}
