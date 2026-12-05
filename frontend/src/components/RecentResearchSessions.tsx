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

const RANGES = [
  { label: "24 hours", days: 1 },
  { label: "2 days", days: 2 },
  { label: "1 week", days: 7 },
];

export function RecentResearchSessions({ showAgentsLink = false }: { showAgentsLink?: boolean }) {
  const [days, setDays] = useState(7);
  const [runs, setRuns] = useState<RunSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const load = async () => {
      let again = true;
      try {
        const data = await fetchRuns(days);
        if (!active) return;
        setRuns(data);
        setError(null);
        again = data.some((r) => ["planning", "running", "awaiting_approval"].includes(r.status));
      } catch (e) {
        if (!active) return;
        console.error("Could not load runs", e);
        setError("Runs could not be loaded.");
      }
      if (again) timer = setTimeout(load, 4000);
    };

    load();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [days]);

  const visible = (runs ?? []).slice(0, 10);

  return (
    <section className="w-full rounded-xl border border-[#1e2330] bg-[#10131E]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2330] px-5 py-4">
        <h2 className="text-sm font-semibold text-white">Recent Research Sessions</h2>
        <div className="flex items-center gap-3">
          <div className="flex gap-1">
            {RANGES.map((r) => (
              <button
                key={r.days}
                type="button"
                onClick={() => setDays(r.days)}
                className={`rounded px-2 py-1 text-xs font-medium transition-colors ${
                  days === r.days
                    ? "bg-indigo-600 text-white"
                    : "text-slate-400 hover:text-slate-200 border border-[#212638]"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          {showAgentsLink && (
            <Link href="/agents" className="flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300">
              Open Agents <ChevronRight size={13} />
            </Link>
          )}
        </div>
      </header>

      <div className="divide-y divide-[#1e2330]">
        {error && <p role="alert" className="px-5 py-6 text-center text-sm text-rose-400">{error}</p>}
        {!error && runs === null && <p className="px-5 py-10 text-center text-sm text-slate-500">Loading...</p>}
        {!error && runs !== null && visible.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            No research sessions in this period. Run a query to see it here.
          </p>
        )}

        {!error &&
          visible.map((run) => (
            <Link
              key={run.id}
              href={`/workflows?run=${encodeURIComponent(run.id)}`}
              className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-[#131622]"
            >
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-medium text-slate-100">{run.query}</h3>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span
                    className={`rounded border px-2 py-0.5 font-semibold ${
                      STATUS_STYLES[run.status] ?? "border-slate-600 bg-slate-700/40 text-slate-300"
                    }`}
                  >
                    {describeRun(run)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={run.created_at} title={new Date(run.created_at).toLocaleString()}>
                    {formatRelativeTime(run.created_at)}
                  </time>
                </div>
                {run.error && (run.status === "failed" || run.status === "interrupted") && (
                  <p className="mt-1 truncate text-xs text-rose-400/80">{run.error}</p>
                )}
              </div>
              <span className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[#2A3143] px-3 py-1.5 text-xs font-medium text-slate-300">
                View details <ChevronRight size={13} />
              </span>
            </Link>
          ))}
      </div>

      {visible.length > 0 && !error && (
        <footer className="flex items-center justify-between border-t border-[#1e2330] px-5 py-3 text-xs text-slate-500">
          <span>Showing {visible.length} run{visible.length === 1 ? "" : "s"}</span>
          <span>Newest first</span>
        </footer>
      )}
    </section>
  );
}