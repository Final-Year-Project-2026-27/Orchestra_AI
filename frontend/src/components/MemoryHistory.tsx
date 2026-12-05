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
    <section className="rounded-xl border border-[#1e2330] bg-[#10131E]">
      <header className="border-b border-[#1e2330] px-5 py-4">
        <h2 className="text-sm font-semibold text-white">History</h2>
        <p className="mt-1 text-xs text-slate-500">
          Every question you asked is kept here, even after it leaves Overview.
        </p>
      </header>

      <div className="divide-y divide-[#1e2330]">
        {error && <p role="alert" className="px-5 py-6 text-center text-sm text-rose-400">{error}</p>}
        {!error && runs === null && <p className="px-5 py-10 text-center text-sm text-slate-500">Loading...</p>}
        {!error && runs !== null && runs.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-slate-500">No history yet.</p>
        )}

        {!error && (runs ?? []).map((run) => {
          const ex = exportsFor(run.id);
          return (
            <div key={run.id} className="flex items-start gap-4 px-5 py-4">
              <Link href={`/workflows?run=${encodeURIComponent(run.id)}`} className="min-w-0 flex-1 hover:opacity-90">
                <h3 className="truncate text-sm font-medium text-slate-100">{run.query}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {describeRun(run)} · {new Date(run.created_at).toLocaleString()} ({formatRelativeTime(run.created_at)})
                </p>
                {run.error && (run.status === "failed" || run.status === "interrupted") && (
                  <p className="mt-1 truncate text-xs text-rose-400/80">{run.error}</p>
                )}
                {ex.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {ex.map((x) => (
                      <li key={x.id} className="flex items-center gap-1.5 text-xs text-emerald-400/90">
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
                className="shrink-0 rounded-lg border border-[#2A3143] p-2 text-slate-400 transition-colors hover:border-rose-500/40 hover:text-rose-400"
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