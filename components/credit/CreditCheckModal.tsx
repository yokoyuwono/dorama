"use client";
/**
 * "Cek Saldo Kredit" modal — OWNED BY AGENT C (replace this stub).
 * Flow: contact → OTP 4 digit (POST /api/auth/otp/request, /verify) → balance + full history (GET /api/me?include=ledger).
 */
import { Modal } from "@/components/ui/Modal";

export function CreditCheckModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Cek Saldo Kredit" size="sm">
      <p className="font-body text-body-md text-light-muted">Segera hadir.</p>
    </Modal>
  );
}
