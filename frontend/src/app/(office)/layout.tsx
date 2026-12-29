"use client";

import {
  ChartColumn, ClipboardList, History, LayoutDashboard, Layers, ListChecks, LogOut, Menu, ScanLine, Search, Settings, TrendingUp, TriangleAlert, Users, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { AccountDialog } from "@/components/account-dialog";
import { Brand } from "@/components/brand";
import { Finder, useOfficeKeys } from "@/components/finder";
import { Avatar, IconButton, Loading } from "@/components/ui/kit";
import { sayError } from "@/components/ui/toast";
import { useApi } from "@/lib/api";
import { initials } from "@/lib/format";
import { Me } from "@/lib/me";
import { useLogout, useSession } from "@/lib/session";
import type { Dashboard, Profile } from "@/lib/types";
import { cn } from "@/lib/utils";

type Page = { href: string; label: string; icon: LucideIcon; admin?: boolean };
const GROUPS: { title: string; pages: Page[] }[] = [
  { title: "Track", pages: [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/orders", label: "Orders", icon: ClipboardList },
    { href: "/trace", label: "Instrument Trace", icon: ScanLine },
    { href: "/defects", label: "Defects", icon: TriangleAlert },
  ] },
  { title: "Results", pages: [
    { href: "/performance", label: "Performance", icon: TrendingUp },
    { href: "/reports", label: "Reports", icon: ChartColumn },
  ] },
  { title: "Set up", pages: [
    { href: "/employees", label: "Employees", icon: Users, admin: true },
    { href: "/types", label: "Instruments", icon: Layers, admin: true },
    { href: "/defect-types", label: "Defect Types", icon: ListChecks },
    { href: "/audit", label: "Audit Log", icon: History },
    { href: "/settings", label: "Settings", icon: Settings, admin: true },
  ] },
];

const mayOpen = (user: Profile) => (page: Page) => !page.admin || user.role === "admin";
const pagesFor = (user: Profile) => GROUPS.flatMap((group) => group.pages).filter(mayOpen(user));

export default function OfficeLayout({ children }: LayoutProps<"/">) {
  const user = useSession("admin", "manager");
  const [open, setOpen] = useState(false);
  const [finding, setFinding] = useState(false);
  const find = () => { setOpen(false); setFinding(true); };
  useOfficeKeys(find);
  if (!user) return <main className="p-7"><Loading /></main>;
  return (
    <Me value={user}>
      <div className="lg:grid lg:grid-cols-[248px_1fr]">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-white/85 px-4 py-2.5 backdrop-blur-xl lg:hidden">
          <Brand square />
          <span className="flex gap-1"><IconButton icon={Search} label="Find" onClick={find} />
          <IconButton icon={open ? X : Menu} label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)} /></span>
        </header>
        <aside className={cn("inset-x-0 top-[57px] bottom-0 z-20 flex-col bg-white max-lg:fixed lg:border-r lg:border-white/80 lg:bg-white/50 lg:shadow-[1px_0_0_rgb(15_23_41/0.06),14px_0_36px_-32px_rgb(24_38_92/0.35)] lg:sticky lg:top-0 lg:flex lg:h-dvh", open ? "flex" : "hidden")}>
          <Side user={user} onFind={find} onNavigate={() => setOpen(false)} />
        </aside>
        <main className="office min-w-0 pb-8">
          <Suspense fallback={<div className="pt-7"><Loading /></div>}>{children}</Suspense>
        </main>
      </div>
      {finding && <Finder pages={pagesFor(user)} onClose={() => setFinding(false)} />}
    </Me>
  );
}

function Side({ user, onFind, onNavigate }: { user: Profile; onFind: () => void; onNavigate: () => void }) {
  const path = usePathname();
  const logout = useLogout();
  const [account, setAccount] = useState(false);
  const held = useApi<Dashboard>("/api/dashboard").data?.instruments.filter((i) => i.state === "held").length ?? 0;
  return (
    <>
      <div className="px-4 pt-5 pb-3">
        <Brand square className="mb-4.5 px-1 max-lg:hidden" />
        <button type="button" onClick={onFind} className="flex h-10.5 w-full items-center gap-2.5 rounded-field border border-line bg-white/85 px-3 text-sm text-grey shadow-card transition hover:border-primary/35 hover:bg-white hover:text-ink">
          <Search aria-hidden className="size-4" /><span className="flex-1 text-left">Find or scan</span><kbd className="rounded-md bg-mist2 px-1.5 text-xs leading-4.5 max-lg:hidden">Ctrl K</kbd>
        </button>
      </div>
      <nav aria-label="Pages" className="min-h-0 flex-1 overflow-y-auto px-3 [scrollbar-width:thin]">
        {GROUPS.map((group) => (
          <div key={group.title} className="mb-3">
            <p className="px-3 pb-1.5 text-xs font-medium text-grey">{group.title}</p>
            <ul>
              {group.pages.filter(mayOpen(user)).map(({ href, label, icon: Icon }) => {
                const active = path === href || path.startsWith(`${href}/`);
                return (
                  <li key={href}>
                    <Link href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
                      className={cn("flex h-9.5 items-center gap-3 rounded-xl px-3 transition max-lg:h-11", active ? "bg-white font-semibold text-primary shadow-card max-lg:bg-tint max-lg:shadow-none" : "text-ink2 hover:bg-white/60 hover:text-ink")}>
                      <Icon className="size-4.5 shrink-0" strokeWidth={1.8} /><span className="flex-1">{label}</span>
                      {href === "/defects" && held > 0 && <span className="rounded-full bg-danger px-1.5 text-xs leading-4.5 font-semibold text-white tabular-nums" title={`${held} held`}><span className="sr-only">held: </span>{held}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="m-3 flex items-center gap-1 rounded-2xl bg-white/65 p-1.5 shadow-card max-lg:bg-subtle max-lg:shadow-none">
        <button type="button" onClick={() => setAccount(true)} title="My account" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1.5 text-left transition hover:bg-subtle">
          <Avatar solid>{initials(user.name)}</Avatar>
          <span className="min-w-0"><span className="block truncate font-semibold">{user.name}</span><span className="block text-sm text-grey">{user.role === "admin" ? "Administrator" : "Manager"}</span></span>
        </button>
        <IconButton icon={LogOut} label="Log out" onClick={() => logout().catch(sayError)} />
      </div>
      {account && <AccountDialog user={user} onClose={() => setAccount(false)} />}
    </>
  );
}
