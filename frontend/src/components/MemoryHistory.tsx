"use client";


import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Trash2, FileDown } from "lucide-react";
import {
  deleteRun, describeRun, fetchExports, fetchRuns, formatRelativeTime,
  type ExportRecord, type RunSummary,
} from "@/lib/api";

export function MemoryHistory() {
  const [runs, setRuns] = useState<RunSummary[] | null>(null);
  const [exportsList, setExportsList] = useState<ExportRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, e] = await Promise.all([fetchRuns(3650), fetchExports()]);
      setRuns(r);
      setExportsList(e);
      setError(null);
    } catch (err) {
      console.error("Could not load history", err);
      setTimeout(() => {
        fetchRuns(3650)
          .then(async (r) => {
            setRuns(r);
            setExportsList(await fetchExports());
            setError(null);
          })
          .catch(() => setError("History could not be loaded."));
      }, 2500);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async (run: RunSummary) => {
    if (!window.confirm(`Delete this research and its report?\n\n${run.query}`)) return;
    try {
      await deleteRun(run.id);
      setRuns((prev) => (prev ?? []).filter((r) => r.id !== run.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this run.");
    }
  };

  const exportsFor = (runId: string) => exportsList.filter((x) => x.run_id === runId);

  return (
    <section className="overflow-hidden rounded-[12px] border border-[#D6D9DF] bg-white">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#D6D9DF] px-5 py-4 sm:px-6">
        <div>
          <h2 className="font-headline text-title-lg text-[#18191D]">History</h2>
          <p className="mt-1 text-body-md text-[#62656D]">
            Every question you asked is kept here, even after it leaves Overview.
          </p>
        </div>
        <p className="font-mono text-mono-md tabular-nums text-[#62656D]">
          {runs?.length ?? 0} archived runs
        </p>
      </header>

      <div className="divide-y divide-[#D6D9DF]">
        {error && <p role="alert" className="px-5 py-6 text-center text-body-md text-[#B3261E]">{error}</p>}
        {!error && runs === null && <p className="px-5 py-10 text-center text-body-md text-[#62656D]">Loading history…</p>}
        {!error && runs !== null && runs.length === 0 && (
          <p className="px-5 py-10 text-center text-body-md text-[#62656D]">No history yet.</p>
        )}

        {!error && (runs ?? []).map((run) => {
          const ex = exportsFor(run.id);
          return (
            <div key={run.id} className="group flex items-start gap-4 px-5 py-4 transition-colors hover:bg-[#F4F5F7] sm:px-6">
              <Link href={`/workflows?run=${encodeURIComponent(run.id)}`} className="min-w-0 flex-1">
                <h3 className="truncate font-label text-label-lg text-[#18191D]">{run.query}</h3>
                <p className="mt-1 font-mono text-mono-md tabular-nums text-[#62656D]">
                  {describeRun(run)} · {new Date(run.created_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "2-digit",
                    year: "numeric",
                  })} · {formatRelativeTime(run.created_at)}
                </p>
                {run.error && (run.status === "failed" || run.status === "interrupted") && (
                  <p className="mt-2 truncate text-label-md text-[#B3261E]">{run.error}</p>
                )}
                {ex.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {ex.map((x) => (
                      <li key={x.id} className="flex items-center gap-1.5 text-label-md text-[#1D6B45]">
                        <FileDown size={12} />
                        Exported {x.kind.toUpperCase()} · {x.file_path} · {formatRelativeTime(x.created_at)}
                      </li>
                    ))}
                  </ul>
                )}
              </Link>
              <button
                type="button"
                onClick={() => handleDelete(run)}
                className="shrink-0 rounded-[9px] border border-[#D6D9DF] p-2 text-[#62656D] transition-colors hover:border-[#B3261E] hover:text-[#B3261E]"
                aria-label="Delete this run"
                title="Delete"
              >
                <Trash2 size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}