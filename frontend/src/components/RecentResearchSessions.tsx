"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { describeRun, fetchRuns, formatRelativeTime, type RunSummary } from "@/lib/api";

const STATUS_STYLES: Record<string, string> = {
  completed: "border-emerald-500/25 bg-emerald-500/10 text-emerald-400",
  running: "border-indigo-500/25 bg-indigo-500/10 text-indigo-300",
  planning: "border-indigo-500/25 bg-indigo-500/10 text-indigo-300",
  awaiting_approval: "border-amber-500/25 bg-amber-500/10 text-amber-300",
  failed: "border-rose-500/25 bg-rose-500/10 text-rose-400",
  interrupted: "border-rose-500/25 bg-rose-500/10 text-rose-400",
};
const ACTIVE = ["planning", "awaiting_approval", "running"];

export function RecentResearchSessions({
  showAgentsLink = false,
}: {
  showAgentsLink?: boolean;
}) {
  const [runs, setRuns] = useState<RunSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      let next = 3000;
      try {
        const data = await fetchRuns(30);
        if (!active) return;
        setRuns(data);
        setError(null);
        if (!data.some((r) => ACTIVE.includes(r.status))) next = 15000;
      } catch (e) {
        if (!active) return;
        console.error("Could not load research sessions", e);
        setError("Research sessions could not be loaded.");
        next = 6000;
      }
      timer = setTimeout(tick, next);
    };
    tick();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  const sessions = (runs ?? []).slice(0, 5);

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

        {!error && runs === null && <p className="px-5 py-10 text-center text-sm text-slate-500">Loading...</p>}

        {!error && runs !== null && sessions.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            No research sessions yet. Run a query to see it here.
          </p>
        )}

        {!error &&
          sessions.map((session) => (
            <Link
              key={session.id}
              href={`/workflows?run=${encodeURIComponent(session.id)}`}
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
                    {describeRun(session)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={session.created_at} title={new Date(session.created_at).toLocaleString()}>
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