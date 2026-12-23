import type { Metadata } from "next";
import { AdminRenders } from "@/components/admin/AdminRenders";

export const metadata: Metadata = { title: "Render" };

export default function AdminRendersPage() {
  return <AdminRenders />;
}
