"use client";
import { useRef } from "react";
import { cn } from "@/lib/format";

/** 4-box OTP input with auto-advance, backspace navigation and paste support. */
export function OtpInput({
  value,
  onChange,
  length = 4,
  disabled,
  invalid,
  autoFocus,
  onComplete,
}: {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  onComplete?: (v: string) => void;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  const set = (next: string) => {
    const clean = next.replace(/\D/g, "").slice(0, length);
    onChange(clean);
    if (clean.length === length) onComplete?.(clean);
  };

  return (
    <div className="flex items-center gap-gutter-sm" role="group" aria-label="Kode OTP">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          value={d}
          disabled={disabled}
          autoFocus={autoFocus && i === 0}
          data-autofocus={autoFocus && i === 0 ? "" : undefined}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={invalid || undefined}
          onChange={(e) => {
            const ch = e.target.value.replace(/\D/g, "").slice(-1);
            const arr = digits.slice();
            arr[i] = ch;
            set(arr.join(""));
            if (ch && i < length - 1) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
            if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
            if (e.key === "ArrowRight" && i < length - 1) refs.current[i + 1]?.focus();
          }}
          onPaste={(e) => {
            e.preventDefault();
            const text = e.clipboardData.getData("text");
            set(text);
            refs.current[Math.min(text.replace(/\D/g, "").length, length - 1)]?.focus();
          }}
          className={cn(
            "w-14 h-14 rounded-md border text-center font-headline text-headline-md text-light-on-surface bg-light-surface transition-colors duration-state-change focus:outline-none focus:border-light-secondary focus:ring-2 focus:ring-light-secondary/10",
            invalid ? "border-light-error" : d ? "border-light-outline-strong" : "border-light-outline",
          )}
        />
      ))}
    </div>
  );
}
