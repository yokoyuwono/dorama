import type { Metadata } from "next";
import { PayoutPanel } from "@/components/admin/PayoutPanel";

export const metadata: Metadata = { title: "Affiliate" };

export default function AdminAffiliatePage() {
  return (
    <div className="pt-gutter-lg">
      <PayoutPanel />
    </div>
  );
}
