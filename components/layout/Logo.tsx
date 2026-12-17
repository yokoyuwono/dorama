import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-gutter-sm rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary">
      <span className="w-7 h-7 rounded bg-light-primary text-light-on-primary inline-flex items-center justify-center">
        <Icon name="bolt" fill className="text-title-md" />
      </span>
      <span className="font-headline text-title-lg text-light-on-surface tracking-tight">KilatAds AI</span>
    </Link>
  );
}
