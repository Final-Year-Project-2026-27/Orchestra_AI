"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { describeRun, fetchRuns, formatRelativeTime, type RunSummary } from "@/lib/api";

const STATUS_STYLES: Record<string, string> = {
  completed: "bg-good text-on-good",
  running: "bg-info text-on-info",
  planning: "bg-info text-on-info",
  awaiting_approval: "bg-warn text-on-warn",
  failed: "bg-bad text-on-bad",
  interrupted: "bg-bad text-on-bad",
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
    <article className="w-full overflow-hidden rounded-md border border-light-outline-variant bg-light-surface-container-lowest">
      <header className="flex items-center justify-between border-b border-light-outline-variant px-6 py-4">
        <h2 className="font-title text-title-md text-light-on-surface">Recent Research Sessions</h2>
        {showAgentsLink && (
          <Link
            href="/agents"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-label text-label-md text-light-tertiary hover:underline"
          >
            Open Agents <ChevronRight size={15} />
          </Link>
        )}
      </header>

      <div className="divide-y divide-light-outline-variant">
        {error && <p role="alert" className="px-6 py-6 text-center text-body-md text-bad">{error}</p>}

        {!error && runs === null && (
          <p className="px-6 py-10 text-center text-body-md text-light-on-surface-variant">Loading...</p>
        )}

        {!error && runs !== null && sessions.length === 0 && (
          <p className="px-6 py-10 text-center text-body-md text-light-on-surface-variant">
            No research sessions yet. Run a query to see it here.
          </p>
        )}

        {!error &&
          sessions.map((session) => (
            <Link
              key={session.id}
              href={`/workflows?run=${encodeURIComponent(session.id)}`}
              className="flex items-center justify-between gap-4 px-6 py-4 transition-colors duration-150 hover:bg-light-surface-container"
            >
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-title text-title-md text-light-on-surface">{session.query}</h3>
                <div className="mt-1.5 flex items-center gap-2.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-label text-label-sm ${
                      STATUS_STYLES[session.status] ??
                      "bg-light-surface-container-highest text-light-on-surface"
                    }`}
                  >
                    {describeRun(session)}
                  </span>
                  <time
                    className="font-mono text-mono-md text-light-on-surface-variant"
                    dateTime={session.created_at}
                    title={new Date(session.created_at).toLocaleString()}
                  >
                    {formatRelativeTime(session.created_at)}
                  </time>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-sm border border-light-outline-variant px-3 py-1.5 font-label text-label-md text-light-on-surface">
                View details <ChevronRight size={15} />
              </span>
            </Link>
          ))}
      </div>

      {sessions.length > 0 && !error && (
        <footer className="flex items-center justify-between border-t border-light-outline-variant bg-light-surface-container-low px-6 py-3">
          <span className="text-body-md text-light-on-surface-variant">
            Showing {sessions.length} recent session{sessions.length === 1 ? "" : "s"}
          </span>
          <span className="font-label text-label-md text-light-on-surface-variant">Newest first</span>
        </footer>
      )}
    </article>
  );
}
