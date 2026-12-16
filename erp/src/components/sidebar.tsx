"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Boxes, Calculator, FileText, Gauge, History, IdCard, Kanban, Layers, ListChecks, Menu, Network, Ruler, Settings, Shield, User, Users, Wallet, X,
} from "lucide-react";
import { cn } from "@/lib/cn";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  gauge: Gauge, users: Users, ruler: Ruler, calculator: Calculator, "file-text": FileText, layers: Layers, boxes: Boxes,
  wallet: Wallet, kanban: Kanban, "id-card": IdCard, network: Network, shield: Shield, settings: Settings, history: History, "list-checks": ListChecks, user: User,
};

export type SidebarItem = { href: string; label: string; icon: string; badge?: string; section: string };

export function Sidebar({ items, sections, brand }: { items: SidebarItem[]; sections: Record<string, string>; brand: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const nav = (
    <nav className="flex flex-col gap-4 p-3">
      {Object.entries(sections).map(([key, label]) => {
        const list = items.filter((i) => i.section === key);
        if (!list.length) return null;
        return (
          <div key={key}>
            <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-sidebar-foreground/50">{label}</p>
            {list.map((i) => {
              const Icon = ICONS[i.icon] ?? Gauge;
              const active = path === i.href || path.startsWith(i.href + "/");
              return (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors",
                    active ? "bg-sidebar-accent font-bold text-white" : "text-sidebar-foreground hover:bg-sidebar-accent/60",
                  )}
                >
                  <Icon className="size-4 shrink-0 opacity-80" />
                  <span className="flex-1">{i.label}</span>
                  {i.badge && <span className="rounded bg-accent/25 px-1.5 text-[10px] text-accent">{i.badge}</span>}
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
      <button className="fixed top-3 z-30 rounded-md border bg-card p-2 lg:hidden ltr:left-3 rtl:right-3 no-print" onClick={() => setOpen(true)} aria-label="Menu">
        <Menu className="size-5" />
      </button>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 overflow-y-auto bg-sidebar lg:block no-print">
        <div className="px-6 py-5 text-sm font-extrabold tracking-[0.2em] text-accent">{brand}</div>
        {nav}
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="absolute top-0 h-full w-72 overflow-y-auto bg-sidebar ltr:left-0 rtl:right-0">
            <div className="flex items-center justify-between px-6 py-5">
              <span className="text-sm font-extrabold tracking-[0.2em] text-accent">{brand}</span>
              <button onClick={() => setOpen(false)} className="text-sidebar-foreground" aria-label="Close"><X className="size-5" /></button>
            </div>
            {nav}
          </aside>
        </div>
      )}
    </>
  );
}
