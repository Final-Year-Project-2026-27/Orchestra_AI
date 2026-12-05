"use client";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FileText, Copy, Download } from "lucide-react";
import { ReportView } from "@/components/ReportView";
import {
  approveRun,
  describeRun,
  fetchRun,
  recordExport,
  TOTAL_STAGES,
  updateRunPlan,
  type Run,
} from "@/lib/api";
import { exportReportPdf, pdfFileName } from "@/lib/exportPdf";

const ACTIVE = ["planning", "awaiting_approval", "running"];

export function TaskExecutionView() {
  const runId = useSearchParams().get("run");
  const [run, setRun] = useState<Run | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [failures, setFailures] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Read the run from the server. The page runs nothing itself.
  useEffect(() => {
    if (!runId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = async () => {
      let next = 2000;
      try {
        const data = await fetchRun(runId);
        if (!active) return;
        setRun(data);
        setLoadError(null);
        setFailures(0);
        if (!ACTIVE.includes(data.status)) return; // finished: stop polling
      } catch (error) {
        if (!active) return;
        setLoadError(error instanceof Error ? error.message : "Could not load this run.");
        setFailures((f) => f + 1);
        next = 3000;
      }
      timer = setTimeout(tick, next);
    };

    tick();
    return () => {
      active = false; // cleanup when leaving the page
      if (timer) clearTimeout(timer);
    };
  }, [runId]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 2200);
  }, []);

  const startEdit = () => {
    if (!run) return;
    setDraft(run.plan.length ? [...run.plan] : [""]);
    setActionError(null);
    setEditing(true);
  };

  const savePlan = async (): Promise<boolean> => {
    if (!run) return false;
    const cleaned = draft.map((s) => s.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      setActionError("The plan needs at least one step.");
      return false;
    }
    setSaving(true);
    setActionError(null);
    try {
      const res = await updateRunPlan(run.id, cleaned);
      setRun((prev) => (prev ? { ...prev, plan: res.plan } : prev));
      setEditing(false);
      return true;
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not save the plan.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!run || approving) return;
    if (editing && !(await savePlan())) return;
    setApproving(true);
    setActionError(null);
    try {
      await approveRun(run.id);
      setRun((prev) =>
        prev ? { ...prev, status: "running", current_stage: "researcher", stage_index: 2 } : prev,
      );
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not approve this run.");
    } finally {
      setApproving(false);
    }
  };

  const report = run?.report ?? "";

  const handleCopy = async () => {
    if (!report) return;
    await navigator.clipboard.writeText(report);
    showToast("Copied to clipboard!");
  };

  const handleDownload = () => {
    if (!report || !run) return;
    const mdName = `${run.query.replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 60) || "report"}.md`;
    const blob = new Blob([report], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = mdName;
    a.click();
    recordExport(run.id, "md", mdName).catch((e) => console.error("Could not log export", e));
    URL.revokeObjectURL(url);
    showToast("Download started!");
  };

  const handleExportPDF = () => {
    if (!report || !run) return;
    try {
      exportReportPdf(report, run.query);
      recordExport(run.id, "pdf", pdfFileName(run.query)).catch((e) =>
        console.error("Could not log export", e),
      );
      showToast("PDF downloaded!");
    } catch (error) {
      console.error("PDF export failed", error);
      showToast("PDF export failed. Check the console.");
    }
  };

  if (!runId) {
    return (
      <p className="text-sm text-slate-500">
        No run selected. Start one on the Agents page, or open one from Overview.
      </p>
    );
  }
  if (!run) {
    const showError = failures >= 4;
    return (
      <p className={`text-sm ${showError ? "text-rose-400" : "text-slate-500"}`}>
        {showError ? (loadError ?? "Could not load this run.") : "Loading run..."}
      </p>
    );
  }

  const isActive = ACTIVE.includes(run.status);
  const doneCount = run.status === "completed" ? TOTAL_STAGES : Math.max(0, run.stage_index - 1);
  const dot =
    run.status === "failed" || run.status === "interrupted"
      ? "bg-rose-500"
      : isActive
        ? "bg-amber-500 animate-pulse shadow-[0_0_8px_rgba(245,158,11,0.6)]"
        : "bg-emerald-500";

  return (
    <div className="w-full max-w-6xl mt-4 relative">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 rounded-lg bg-slate-800 border border-slate-600 px-4 py-2 text-sm text-slate-100 shadow-lg">
          {toast}
        </div>
      )}

      <div className="mb-6">
        <div className="flex items-center gap-3">
          <div className={`w-2.5 h-2.5 rounded-full ${dot}`} />
          <h2 className="text-xl font-semibold text-white truncate max-w-3xl">Task: {run.query}</h2>
        </div>
        <p className="text-slate-500 text-sm ml-5 mt-1">{describeRun(run)}</p>
        <div className="ml-5 mt-3 flex gap-1 max-w-md" aria-label="Progress">
          {Array.from({ length: TOTAL_STAGES }, (_, i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 rounded ${
                i < doneCount
                  ? "bg-emerald-500"
                  : run.status === "failed" && i === doneCount
                    ? "bg-rose-500"
                    : isActive && i === doneCount
                      ? "bg-amber-500 animate-pulse"
                      : "bg-[#212638]"
              }`}
            />
          ))}
        </div>
      </div>

      {run.error && (
        <p role="alert" className="mb-5 rounded-lg border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {run.error}
        </p>
      )}
      {(actionError || (loadError && failures >= 4)) && (
        <p role="alert" className="mb-5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          {actionError ?? loadError}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-8">
        <div className="flex flex-col gap-8">
          <div className="bg-[#10131E] border border-[#1e2330] rounded-xl p-5">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-semibold text-slate-200">Generated Research Plan</h3>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded bg-indigo-500/20 text-indigo-300">
                {run.status.replaceAll("_", " ")}
              </span>
            </div>

            {editing ? (
              <div className="space-y-2 mb-4">
                {draft.map((step, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <span className="text-xs text-slate-500 pt-2 w-5 shrink-0">{idx + 1}.</span>
                    <textarea
                      rows={2}
                      value={step}
                      onChange={(e) =>
                        setDraft((d) => d.map((s, i) => (i === idx ? e.target.value : s)))
                      }
                      className="flex-1 rounded bg-[#0A0D15] border border-[#212638] px-2 py-1.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setDraft((d) => d.filter((_, i) => i !== idx))}
                      className="text-slate-500 hover:text-rose-400 px-1 pt-1.5"
                      aria-label="Remove step"
                    >
                      ✕
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setDraft((d) => [...d, ""])}
                  className="text-xs text-indigo-400 hover:text-indigo-300"
                >
                  + Add step
                </button>
              </div>
            ) : run.plan.length === 0 ? (
              <p className="text-sm text-slate-500 italic">Waiting for agents to draft plan...</p>
            ) : (
              <ol className="list-decimal list-inside text-sm text-slate-400 space-y-2 mb-4">
                {run.plan.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ol>
            )}

            {/* Edit and Approve exist only while the SERVER says the run is waiting */}
            {run.status === "awaiting_approval" && (
              <div className="flex flex-wrap gap-2">
                {editing ? (
                  <>
                    <button
                      onClick={savePlan}
                      disabled={saving}
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-medium"
                    >
                      {saving ? "Saving..." : "Save changes"}
                    </button>
                    <button
                      onClick={() => setEditing(false)}
                      disabled={saving}
                      className="px-3 py-1.5 rounded border border-[#2A3143] text-slate-300 hover:bg-[#1A1F2C] text-xs font-medium"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    onClick={startEdit}
                    disabled={run.plan.length === 0}
                    className="px-3 py-1.5 rounded border border-[#2A3143] text-slate-300 hover:bg-[#1A1F2C] disabled:opacity-50 text-xs font-medium"
                  >
                    Edit plan
                  </button>
                )}
                <button
                  onClick={handleApprove}
                  disabled={approving || saving}
                  className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-medium transition-colors"
                >
                  {approving ? "Approving..." : "Approve & Run"}
                </button>
              </div>
            )}
          </div>

          <div>
            <h3 className="font-semibold text-slate-200 mb-4">Live Agent Execution Trace</h3>
            <div className="relative pl-6 space-y-8 before:absolute before:inset-y-0 before:left-2.5 before:w-px before:bg-[#212638]">
              {run.steps.length === 0 && (
                <p className="text-sm text-slate-500 italic">No agent actions recorded yet.</p>
              )}
              {run.steps.map((step) => (
                <TraceStep
                  key={step.id}
                  status={step.status}
                  title={step.title}
                  role={step.role}
                  tag={step.tag ?? ""}
                  tagType={(step.tag_type as "success" | "warning" | "neutral") ?? "success"}
                  time={step.duration_ms != null ? `${(step.duration_ms / 1000).toFixed(1)}s` : ""}
                  description={step.description ?? ""}
                />
              ))}
              {run.status === "running" && (
                <TraceStep
                  status="pending"
                  title={`Working: ${describeRun(run).replace("Running: ", "")}`}
                  role="ORCHESTRATOR"
                  tag="Processing"
                  tagType="neutral"
                  time=""
                  description="This keeps running on the server even if you leave this page."
                />
              )}
            </div>
          </div>
        </div>

        <div>
          <div className="bg-[#10131E] border border-[#1e2330] rounded-xl flex flex-col h-full overflow-hidden max-h-[800px] sticky top-4">
            <div className="p-4 border-b border-[#1e2330] flex items-center justify-between bg-[#151926]">
              <div className="flex items-center gap-2">
                <FileText size={16} className="text-indigo-400" />
                <span className="text-sm font-medium text-slate-200">output.md</span>
              </div>
              {run.steps.some((s) => s.status === "warning" && s.role === "GROUNDEDNESS-CHECKER") && (
                <span className="text-[10px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                  Unverified citations present
                </span>
              )}
            </div>

            <ReportView run={run} onSaved={(text) => setRun((prev) => (prev ? { ...prev, report: text } : prev))} />

            <div className="p-4 border-t border-[#1e2330] flex items-center justify-between text-slate-500 text-xs">
              <span>{describeRun(run)}</span>
              <div className="flex gap-2">
                <button
                  onClick={handleCopy}
                  disabled={!report}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded hover:bg-[#1A1F2C] hover:text-slate-300 transition-colors border border-transparent hover:border-[#212638] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Copy size={13} /> Copy MD
                </button>
                <button
                  onClick={handleDownload}
                  disabled={!report}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded hover:bg-[#1A1F2C] hover:text-slate-300 transition-colors border border-transparent hover:border-[#212638] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Download size={13} /> .md
                </button>
                <button
                  onClick={handleExportPDF}
                  disabled={!report}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Download size={13} /> Export PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TraceStep({
  status,
  title,
  role,
  tag,
  time,
  description,
  tagType = "success",
}: {
  status: "success" | "warning" | "pending";
  title: string;
  role: string;
  tag: string;
  time: string;
  description: string;
  tagType?: "success" | "warning" | "neutral";
}) {
  const ring =
    status === "success"
      ? "bg-emerald-600/20 border-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.3)]"
      : status === "warning"
        ? "bg-amber-500/20 border-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.3)]"
        : "bg-slate-700/50 border-slate-500";
  const core =
    status === "success" ? "bg-emerald-400" : status === "warning" ? "bg-amber-400" : "bg-slate-400 animate-pulse";
  const tagStyle =
    tagType === "success"
      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
      : tagType === "warning"
        ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
        : "bg-slate-700/50 text-slate-300 border-slate-600";

  return (
    <div className="relative">
      <div className="absolute -left-[27px] top-1">
        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center relative z-10 box-content -ml-2.5 ${ring}`}>
          <div className={`w-2 h-2 rounded-full ${core}`} />
        </div>
      </div>
      <div>
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-baseline gap-2">
            <h4 className="text-slate-200 font-medium">{title}</h4>
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500">• {role}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${tagStyle}`}>
              {tag}
            </span>
            <span className="text-xs text-slate-500">{time}</span>
          </div>
        </div>
        <p className="text-sm text-slate-400 leading-relaxed pr-12">{description}</p>
      </div>
    </div>
  );
}