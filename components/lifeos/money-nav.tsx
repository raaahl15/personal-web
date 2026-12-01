import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/app/money", label: "Ringkasan" },
  { href: "/app/money/transaksi", label: "Transaksi" },
  { href: "/app/money/rencana", label: "Rencana" },
  { href: "/app/money/laporan", label: "Laporan" },
  { href: "/app/money/kekayaan", label: "Kekayaan" },
  { href: "/app/money/target", label: "Target" },
  { href: "/app/money/invest", label: "Invest" },
  { href: "/app/money/pengaturan", label: "Pengaturan" },
] as const;

/** Judul + tab sub-halaman Money. `active` = href tab yang sedang dibuka. */
export function MoneyHeader({ active, title, action }: { active: (typeof TABS)[number]["href"]; title: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-subtle">Life OS · Money</p>
          <h1 className="mt-1 text-[clamp(2.25rem,4vw,2.75rem)] leading-tight font-light">{title}</h1>
        </div>
        {action}
      </div>
      <nav
        aria-label="Bagian Money"
        className="-mx-1 flex max-w-full gap-1 overflow-x-auto pt-1 pr-8 pb-1 pl-1 [mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)] sm:w-fit sm:rounded-full sm:bg-muted sm:p-1 sm:[mask-image:none]"
      >
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active === t.href ? "page" : undefined}
            className={cn(
              "flex h-10 shrink-0 items-center rounded-full px-4 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active === t.href ? "bg-card font-semibold text-foreground shadow-sm" : "hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
