import { cn } from "@/lib/format";

/** Material Symbols Outlined icon (self-hosted font). */
export function Icon({ name, fill, className }: { name: string; fill?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("material-symbols-outlined", fill && "icon-fill", className)}>
      {name}
    </span>
  );
}
