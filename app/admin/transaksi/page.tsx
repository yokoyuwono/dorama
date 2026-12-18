import type { Metadata } from "next";
import { AdminTransactions } from "@/components/admin/AdminTransactions";

export const metadata: Metadata = { title: "Transaksi" };

export default function AdminTransactionsPage() {
  return <AdminTransactions />;
}
