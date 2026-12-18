import type { Metadata } from "next";
import { AdminProviders } from "@/components/admin/AdminProviders";

export const metadata: Metadata = { title: "Saldo API" };

export default function AdminProvidersPage() {
  return <AdminProviders />;
}
