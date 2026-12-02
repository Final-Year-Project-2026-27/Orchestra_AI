"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatRelativeTime } from "@/lib/api";
import {
  getResearchSessionsSnapshot,
  getServerResearchSessionsSnapshot,
  subscribeToResearchSessions,
} from "@/lib/research-sessions";

const STATUS_STYLES: Record<string, string> = {
  completed: "border-emerald-500/25 bg-emerald-500/10 text-emerald-400",
  running: "border-indigo-500/25 bg-indigo-500/10 text-indigo-300",
  failed: "border-rose-500/25 bg-rose-500/10 text-rose-400",
};

export function RecentResearchSessions({
  showAgentsLink = false,
}: {
  showAgentsLink?: boolean;
}) {
  const snapshot = useSyncExternalStore(
    subscribeToResearchSessions,
    getResearchSessionsSnapshot,
    getServerResearchSessionsSnapshot,
  );
  const sessions = snapshot.sessions.slice(0, 5);
  const error = snapshot.error;

  return (
    <section className="w-full rounded-xl border border-[#1e2330] bg-[#10131E]">
      <header className="flex items-center justify-between border-b border-[#1e2330] px-5 py-4">
        <h2 className="text-sm font-semibold text-white">Recent Research Sessions</h2>
        {showAgentsLink && (
          <Link
            href="/agents"
            className="flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
          >
            Open Agents <ChevronRight size={13} />
          </Link>
        )}
      </header>

      <div className="divide-y divide-[#1e2330]">
        {error && <p role="alert" className="px-5 py-6 text-center text-sm text-rose-400">{error}</p>}

        {!error && sessions.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            No research sessions yet. Run a query to see it here.
          </p>
        )}

        {!error &&
          sessions.map((session) => (
            <Link
              key={session.id}
              href={`/workflows?session=${encodeURIComponent(session.id)}`}
              className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-[#131622]"
            >
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-medium text-slate-100">{session.query}</h3>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span
                    className={`rounded border px-2 py-0.5 font-semibold ${
                      STATUS_STYLES[session.status] ??
                      "border-slate-600 bg-slate-700/40 text-slate-300"
                    }`}
                  >
                    {session.status === "completed"
                      ? "Completed"
                      : session.status === "failed"
                        ? "Failed"
                        : session.status === "running"
                          ? "Running"
                          : session.status.replaceAll("_", " ")}
                  </span>
                  <span aria-hidden="true">·</span>
                  <time
                    dateTime={session.created_at}
                    title={session.created_at ? new Date(session.created_at).toLocaleString() : undefined}
                  >
                    {formatRelativeTime(session.created_at)}
                  </time>
                </div>
              </div>
              <span className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[#2A3143] px-3 py-1.5 text-xs font-medium text-slate-300">
                View details <ChevronRight size={13} />
              </span>
            </Link>
          ))}
      </div>

      {sessions.length > 0 && !error && (
        <footer className="flex items-center justify-between border-t border-[#1e2330] px-5 py-3 text-xs text-slate-500">
          <span>Showing {sessions.length} recent session{sessions.length === 1 ? "" : "s"}</span>
          <span>Newest first</span>
        </footer>
      )}
    </section>
  );
}
