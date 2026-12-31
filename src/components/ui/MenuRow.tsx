import type { LucideIcon } from "lucide-react";

/** One line of the account menu. */
export function MenuRow({ icon: Icon, label, value, onClick }: { icon: LucideIcon; label: string; value?: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" data-closes onClick={onClick} className="flex min-h-11 w-full items-center gap-3 py-2 text-left font-sans text-[15px] font-semibold text-parchment transition-colors hover:text-gold">
      <Icon size={16} className="shrink-0" />
      <span className="min-w-0 flex-1">{label}</span>
      {value && <span className="font-sans shrink-0 text-[13px] text-parchment-muted">{value}</span>}
    </button>
  );
}
