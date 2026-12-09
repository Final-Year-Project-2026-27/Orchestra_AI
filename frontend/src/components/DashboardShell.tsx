"use client";

import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/Sidebar";

// Pages that keep their original dark content. The sidebar is identical everywhere.
const DARK_CONTENT_ROUTES = ["/memory", "/executions"];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const dark = DARK_CONTENT_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));

  return (
    <div className="flex h-screen w-full overflow-hidden bg-light-surface">
      <Sidebar />
      <main
        className={`custom-scrollbar relative flex h-screen flex-1 flex-col overflow-y-auto ${
          dark ? "dark-surface bg-[#06080C]" : "bg-light-surface"
        }`}
      >
        <div
          className={`mx-auto w-full max-w-7xl flex-1 ${dark ? "px-8 py-10" : "px-6 py-7 lg:px-8"}`}
        >
          {children}
        </div>
      </main>
    </div>
  );
}
