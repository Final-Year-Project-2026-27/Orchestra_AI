"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Cpu,
  Workflow,
  Wrench,
  Database,
  Activity,
  Settings,
  ChevronLeft,
  ChevronRight,
  LogOut,
} from "lucide-react";
import { signOut } from "firebase/auth";
import { useAuth } from "@/contexts/AuthContext";
import { getFirebaseAuth } from "@/lib/firebase";

export function Sidebar() {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();

  const handleSignOut = async () => {
    setLogoutError(null);
    try {
      await signOut(getFirebaseAuth());
      router.replace("/login");
    } catch (error) {
      console.error("Firebase sign-out failed", error);
      setLogoutError("Could not sign out. Please try again.");
    }
  };

  return (
    <aside
      className={`relative flex h-screen shrink-0 flex-col border-r border-light-outline-variant bg-light-surface-container-low font-label transition-all duration-300 ease-orchestra ${
        isCollapsed ? "w-20" : "w-64"
      }`}
    >
      <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="absolute -right-3 top-8 z-10 rounded-full border border-light-outline-variant bg-light-surface-container-lowest p-1 text-light-on-surface-variant transition-colors hover:text-light-on-surface"
      >
        {isCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
      </button>

      <div className="flex flex-1 flex-col gap-6 overflow-hidden p-5">
        <Link
          href="/overview"
          className={`flex items-center gap-3 rounded-sm px-2 py-1 text-light-on-surface ${
            isCollapsed ? "justify-center px-0" : ""
          }`}
        >
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-light-primary font-mono text-mono-md font-medium text-light-on-primary">
            {">_"}
          </span>
          {!isCollapsed && (
            <span className="truncate font-headline text-headline-md tracking-tight">Orchestra AI</span>
          )}
        </Link>

        <nav aria-label="Primary" className="custom-scrollbar flex flex-col gap-1 overflow-y-auto overflow-x-hidden">
          {NAV_ITEMS.map((item) => (
            <NavItem
              key={item.href}
              href={item.href}
              icon={item.icon}
              label={item.label}
              badge={!isCollapsed ? item.badge : undefined}
              collapsed={isCollapsed}
              active={isActive(pathname, item.href)}
            />
          ))}
        </nav>
      </div>

      <div className="flex flex-col gap-2 border-t border-light-outline-variant p-5">
        <NavItem
          href="/settings"
          icon={<Settings size={20} />}
          label="Settings"
          collapsed={isCollapsed}
          active={isActive(pathname, "/settings")}
        />
        {user?.email && !isCollapsed && (
          <p
            className="truncate px-3.5 py-1 font-mono text-mono-md text-light-on-surface-variant"
            title={user.email}
          >
            {user.email}
          </p>
        )}
        {logoutError && !isCollapsed && (
          <p role="alert" className="px-3.5 text-label-md text-bad">{logoutError}</p>
        )}
        <button
          type="button"
          onClick={handleSignOut}
          title={isCollapsed ? "Sign out" : undefined}
          aria-label="Sign out"
          className={`flex w-full items-center gap-3 rounded-sm py-2 text-left text-label-lg text-light-on-surface-variant transition-colors duration-150 hover:bg-light-surface-container-high hover:text-light-on-surface ${
            isCollapsed ? "justify-center px-0" : "px-3.5"
          }`}
        >
          <LogOut size={20} />
          {!isCollapsed && <span>Sign out</span>}
        </button>
      </div>
    </aside>
  );
}

const NAV_ITEMS: { href: string; label: string; icon: React.ReactNode; badge?: string }[] = [
  { href: "/overview", label: "Overview", icon: <LayoutDashboard size={20} /> },
  { href: "/agents", label: "Agents", icon: <Cpu size={20} /> },
  { href: "/workflows", label: "Workflows", icon: <Workflow size={20} />, badge: "Live" },
  { href: "/tools", label: "Tools", icon: <Wrench size={20} /> },
  { href: "/memory", label: "Memory", icon: <Database size={20} /> },
  { href: "/executions", label: "Executions", icon: <Activity size={20} /> },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavItem({
  href,
  icon,
  label,
  active,
  badge,
  collapsed,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  badge?: string;
  collapsed: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      title={collapsed ? label : undefined}
      className={`flex items-center gap-3 rounded-sm py-2.5 text-label-lg whitespace-nowrap transition-colors duration-150 ${
        collapsed ? "justify-center px-0" : "px-3.5"
      } ${
        active
          ? "bg-light-primary text-light-on-primary"
          : "text-light-on-surface-variant hover:bg-light-surface-container-high hover:text-light-on-surface"
      }`}
    >
      <span className="shrink-0">{icon}</span>
      {!collapsed && (
        <>
          <span className="flex-1 truncate">{label}</span>
          {badge && (
            <span className="rounded-full bg-good px-2 py-0.5 text-label-sm uppercase tracking-wider text-on-good">
              {badge}
            </span>
          )}
        </>
      )}
    </Link>
  );
}
