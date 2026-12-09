"use client";

import { Sidebar } from "@/components/Sidebar";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen w-full overflow-hidden bg-light-surface">
      <Sidebar />
      <main className="custom-scrollbar relative flex h-screen flex-1 flex-col overflow-y-auto bg-light-surface">
        <div className="mx-auto w-full max-w-7xl flex-1 px-6 py-7 lg:px-8">{children}</div>
      </main>
    </div>
  );
}
