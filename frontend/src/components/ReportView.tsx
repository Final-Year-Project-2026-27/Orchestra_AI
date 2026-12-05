"use client";
import { useState, type ReactNode } from "react";
import { saveReport, type Run, type UnverifiedClaim } from "@/lib/api";

function highlight(report: string, claims: UnverifiedClaim[]): ReactNode[] {
  const ranges: [number, number][] = [];
  claims.forEach((c) => {
    const i = c.claim ? report.indexOf(c.claim) : -1;
    if (i >= 0) ranges.push([i, i + c.claim.length]);
  });
  ranges.sort((a, b) => a[0] - b[0]);

  const out: ReactNode[] = [];
  let pos = 0;
  ranges.forEach(([s, e], k) => {
    if (s < pos) return;
    if (s > pos) out.push(report.slice(pos, s));
    out.push(
      <mark key={k} className="rounded bg-amber-500/20 px-0.5 text-amber-200 underline decoration-amber-500/60 decoration-dotted">
        {report.slice(s, e)}
      </mark>,
    );
    pos = e;
  });
  out.push(report.slice(pos));
  return out;
}

export function ReportView({ run, onSaved }: { run: Run; onSaved: (text: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const report = run.report ?? "";
  const claims = run.unverified_claims ?? [];
  const canEdit = run.status === "completed" && !!report;

  if (!report) {
    return (
      <div className="flex-1 p-5 flex items-center justify-center text-sm text-slate-600">
        {run.status === "failed" || run.status === "interrupted"
          ? "The report could not be completed."
          : "Report generation in progress..."}
      </div>
    );
  }

  const save = async () => {
    if (!draft.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await saveReport(run.id, draft);
      onSaved(draft);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto">
      {canEdit && (
        <div className="flex items-center justify-end gap-2 px-5 pt-3">
          {editing ? (
            <>
              <button onClick={() => setEditing(false)} className="rounded px-2 py-1 text-xs text-slate-400 hover:text-slate-200">Cancel</button>
              <button onClick={save} disabled={saving} className="rounded bg-indigo-600 px-2 py-1 text-xs text-white disabled:opacity-60">
                {saving ? "Saving..." : "Save changes"}
              </button>
            </>
          ) : (
            <button onClick={() => { setDraft(report); setEditing(true); }} className="rounded border border-[#212638] px-2 py-1 text-xs text-slate-300 hover:text-white">
              Edit report
            </button>
          )}
        </div>
      )}
      {error && <p className="px-5 pt-2 text-xs text-rose-400">{error}</p>}

      {editing ? (
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="m-5 h-[420px] w-[calc(100%-2.5rem)] resize-y rounded-lg border border-[#212638] bg-[#0A0D15] p-3 font-mono text-sm text-slate-200 focus:border-indigo-500 focus:outline-none"
        />
      ) : (
        <div className="p-5 whitespace-pre-wrap text-sm text-slate-300 leading-relaxed font-mono">
          {highlight(report, claims)}
        </div>
      )}

      {!editing && run.groundedness_ok === false && (
        <p className="mx-5 mb-4 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
          The groundedness check could not finish. This report is not verified.
        </p>
      )}

      {!editing && claims.length > 0 && (
        <div className="mx-5 mb-5 rounded-lg border border-amber-500/25 bg-amber-500/5 p-3">
          <h4 className="mb-2 text-xs font-semibold text-amber-300">Why these were flagged ({claims.length})</h4>
          <ul className="space-y-2 text-xs text-slate-400">
            {claims.map((c, i) => (
              <li key={i}>
                <span className="text-slate-300">“{c.claim.length > 140 ? c.claim.slice(0, 140) + "…" : c.claim}”</span>
                <br />
                <span className="text-amber-400/90">Reason: {c.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}