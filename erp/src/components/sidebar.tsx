"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Boxes, Calculator, FileText, Gauge, History, IdCard, Kanban, Layers, ListChecks, Menu, Network, Ruler, Settings, Shield, User, Users, Wallet, X,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { BrandLogo } from "@/components/brand";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  gauge: Gauge, users: Users, ruler: Ruler, calculator: Calculator, "file-text": FileText, layers: Layers, boxes: Boxes,
  wallet: Wallet, kanban: Kanban, "id-card": IdCard, network: Network, shield: Shield, settings: Settings, history: History, "list-checks": ListChecks, user: User,
};

export type SidebarItem = { href: string; label: string; icon: string; badge?: string; section: string };

export function Sidebar({ items, sections }: { items: SidebarItem[]; sections: Record<string, string> }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const nav = (
    <nav className="flex flex-col gap-4 p-3">
      {Object.entries(sections).map(([key, label]) => {
        const list = items.filter((i) => i.section === key);
        if (!list.length) return null;
        return (
          <div key={key}>
            <p className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-sidebar-foreground/55">{label}</p>
            {list.map((i) => {
              const Icon = ICONS[i.icon] ?? Gauge;
              const active = path === i.href || path.startsWith(i.href + "/");
              return (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-full px-3.5 py-2 text-sm transition-colors",
                    active ? "brand-gradient font-bold shadow-sm" : "text-sidebar-foreground hover:bg-sidebar-accent",
                  )}
                >
                  <Icon className="size-4 shrink-0 opacity-80" />
                  <span className="flex-1">{i.label}</span>
                  {i.badge && <span className={cn("rounded-full px-1.5 text-[10px]", active ? "bg-white/20 text-white" : "bg-accent/15 text-accent")}>{i.badge}</span>}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
  return (
    <>
      <button className="fixed top-3 z-30 rounded-full border bg-card p-2 lg:hidden ltr:left-3 rtl:right-3 no-print" onClick={() => setOpen(true)} aria-label="Menu">
        <Menu className="size-5" />
      </button>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 overflow-y-auto border-e bg-sidebar lg:block no-print">
        <div className="px-5 pt-5 pb-3"><BrandLogo chip /></div>
        {nav}
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="absolute top-0 h-full w-72 overflow-y-auto bg-sidebar ltr:left-0 rtl:right-0">
            <div className="flex items-center justify-between px-6 py-5">
              <BrandLogo chip className="w-44" />
              <button onClick={() => setOpen(false)} className="text-sidebar-foreground" aria-label="Close"><X className="size-5" /></button>
            </div>
            {nav}
          </aside>
        </div>
      )}
    </>
  );
}
