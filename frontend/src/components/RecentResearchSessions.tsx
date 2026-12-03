"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { describeRunProgress, formatRelativeTime, type RunStatus } from "@/lib/api";
import { useRuns } from "@/hooks/useRuns";

const STATUS_STYLES: Record<RunStatus, string> = {
  completed: "border-emerald-500/25 bg-emerald-500/10 text-emerald-400",
  running: "border-amber-500/25 bg-amber-500/10 text-amber-300",
  planning: "border-amber-500/25 bg-amber-500/10 text-amber-300",
  awaiting_approval: "border-indigo-500/25 bg-indigo-500/10 text-indigo-300",
  failed: "border-rose-500/25 bg-rose-500/10 text-rose-400",
  interrupted: "border-rose-500/25 bg-rose-500/10 text-rose-400",
};

const STATUS_LABELS: Record<RunStatus, string> = {
  completed: "Completed",
  running: "Running",
  planning: "Planning",
  awaiting_approval: "Needs approval",
  failed: "Failed",
  interrupted: "Interrupted",
};

export function RecentResearchSessions({
  showAgentsLink = false,
}: {
  showAgentsLink?: boolean;
}) {
  const { runs, loading, error } = useRuns(5);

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
        {error && runs.length === 0 && (
          <p role="alert" className="px-5 py-6 text-center text-sm text-rose-400">
            Could not load your runs: {error}
          </p>
        )}

        {loading && <p className="px-5 py-10 text-center text-sm text-slate-500">Loading runs...</p>}

        {!loading && !error && runs.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            No research sessions yet. Run a query to see it here.
          </p>
        )}

        {runs.map((run) => {
          const broken = run.status === "failed" || run.status === "interrupted";
          return (
            <Link
              key={run.id}
              href={`/workflows?session=${encodeURIComponent(run.id)}`}
              className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-[#131622]"
            >
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-medium text-slate-100">{run.query}</h3>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className={`rounded border px-2 py-0.5 font-semibold ${STATUS_STYLES[run.status]}`}>
                    {STATUS_LABELS[run.status]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <time
                    dateTime={run.created_at}
                    title={new Date(run.created_at).toLocaleString()}
                  >
                    {formatRelativeTime(run.created_at)}
                  </time>
                </div>
                {run.status !== "completed" && (
                  <p className={`mt-2 line-clamp-2 text-xs ${broken ? "text-rose-300/90" : "text-slate-400"}`}>
                    {describeRunProgress(run)}
                  </p>
                )}
              </div>
              <span className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[#2A3143] px-3 py-1.5 text-xs font-medium text-slate-300">
                {broken ? "Open and retry" : "View details"} <ChevronRight size={13} />
              </span>
            </Link>
          );
        })}
      </div>

      {runs.length > 0 && (
        <footer className="flex items-center justify-between border-t border-[#1e2330] px-5 py-3 text-xs text-slate-500">
          <span>Showing {runs.length} recent session{runs.length === 1 ? "" : "s"}</span>
          <span>Newest first</span>
        </footer>
      )}
    </section>
  );
}
