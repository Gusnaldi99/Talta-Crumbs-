"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  ClipboardList,
  LogOut,
  Menu,
  Package,
  Receipt,
  Settings,
  ShoppingBag,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { signOutAction } from "@/actions/store";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  primaryMobile?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/kasir", label: "Kasir", icon: ShoppingBag, primaryMobile: true },
  { href: "/po", label: "Pre-Order", icon: ClipboardList, primaryMobile: true },
  { href: "/resep", label: "Resep", icon: BookOpen, primaryMobile: true },
  { href: "/", label: "Laporan", icon: BarChart3, primaryMobile: true },
  { href: "/bahan", label: "Bahan & Packing", icon: Package },
  { href: "/biaya", label: "Biaya", icon: Wallet },
  { href: "/pelanggan", label: "Pelanggan", icon: Users },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings },
];

export function AppShell({
  storeName,
  children,
}: {
  storeName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  const primaryMobileItems = NAV_ITEMS.filter((i) => i.primaryMobile);
  const secondaryMobileItems = NAV_ITEMS.filter((i) => !i.primaryMobile);

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col md:flex-row">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-60 md:fixed md:inset-y-0 bg-surface border-r-2 border-ink p-4 z-30">
        <Link
          href="/"
          className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-lilac border-2 border-ink shadow-[2px_2px_0px_#1F1B18] mb-5"
        >
          <Receipt className="w-5 h-5 text-ink shrink-0" aria-hidden={true} />
          <div className="min-w-0">
            <p className="font-extrabold text-sm leading-tight truncate">{storeName}</p>
            <p className="text-[11px] font-semibold text-ink/80">Bakery POS &amp; HPP</p>
          </div>
        </Link>

        <nav aria-label="Menu utama" className="flex-1 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 min-h-11 rounded-xl text-sm font-bold transition-colors border-2",
                  active
                    ? "bg-lilac border-ink text-ink shadow-[2px_2px_0px_#1F1B18]"
                    : "border-transparent text-ink-muted hover:bg-muted hover:text-ink"
                )}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <form action={signOutAction} className="pt-3 mt-3 border-t-2 border-muted">
          <button
            type="submit"
            className="w-full flex items-center gap-3 px-3 min-h-11 rounded-xl text-sm font-bold text-[#991B1B] hover:bg-[#FEE2E2] transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden={true} />
            <span>Keluar</span>
          </button>
        </form>
      </aside>

      {/* Main content */}
      <main className="flex-1 md:pl-60 pb-24 md:pb-8">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-6">{children}</div>
      </main>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Navigasi bawah"
        className="md:hidden fixed bottom-0 inset-x-0 bg-surface border-t-2 border-ink z-40 px-1.5 py-1.5"
      >
        <div className="grid grid-cols-5 gap-1">
          {primaryMobileItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center min-h-12 rounded-xl text-[11px] font-bold border-2 transition-colors",
                  active
                    ? "bg-lilac border-ink text-ink"
                    : "border-transparent text-ink-muted"
                )}
              >
                <Icon className="w-4 h-4 mb-0.5" aria-hidden={true} />
                <span className="truncate max-w-full px-1">{item.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            aria-label="Menu lainnya"
            className={cn(
              "flex flex-col items-center justify-center min-h-12 rounded-xl text-[11px] font-bold border-2 transition-colors",
              secondaryMobileItems.some((i) => isActive(i.href))
                ? "bg-lilac border-ink text-ink"
                : "border-transparent text-ink-muted"
            )}
          >
            <Menu className="w-4 h-4 mb-0.5" aria-hidden={true} />
            <span>Lainnya</span>
          </button>
        </div>
      </nav>

      {/* Mobile "Lainnya" sheet */}
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-ink/40 flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="Menu tambahan"
          onClick={() => setMoreOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setMoreOpen(false);
          }}
        >
          <div
            className="w-full bg-surface border-t-2 border-ink rounded-t-3xl p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="font-extrabold text-base">{storeName}</p>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Tutup menu"
                className="w-11 h-11 rounded-xl border-2 border-ink flex items-center justify-center bg-muted"
              >
                <X className="w-5 h-5" aria-hidden={true} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {secondaryMobileItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMoreOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 px-3.5 min-h-12 rounded-xl border-2 border-ink font-bold text-sm",
                      active ? "bg-lilac shadow-[2px_2px_0px_#1F1B18]" : "bg-canvas"
                    )}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <form action={signOutAction} className="pt-2">
              <button
                type="submit"
                className="w-full min-h-12 rounded-xl border-2 border-ink bg-[#FEE2E2] text-[#991B1B] font-bold text-sm flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" aria-hidden={true} />
                <span>Keluar dari Akun</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
