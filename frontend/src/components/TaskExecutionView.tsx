"use client";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FileText, Copy, Download, Check, RefreshCw, Hourglass } from "lucide-react";
import { PageHero } from "@/components/PageHero";
import { ReportView } from "@/components/ReportView";
import {
  approveRun,
  describeRun,
  stageLabel,
  fetchRun,
  recordExport,
  TOTAL_STAGES,
  updateRunPlan,
  type Run,
} from "@/lib/api";
import { exportReportPdf, pdfFileName } from "@/lib/exportPdf";

const ACTIVE = ["planning", "awaiting_approval", "running"];
const STAGE_ORDER = [
  "planner",
  "researcher",
  "fact_checker",
  "contradiction_checker",
  "summarizer",
  "writer",
  "groundedness_checker",
];

export function WorkflowHero({ children, aside }: { children?: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <PageHero
      title="Live Workflow Trace"
      subtitle="Monitor real-time agent coordination, step-by-step logic, and fact-checking processes."
      aside={aside}
    >
      {children}
    </PageHero>
  );
}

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
      <div className="flex flex-col gap-6">
        <WorkflowHero />
        <p className="text-body-md text-light-on-surface-variant">
          No run selected. Start one on the Agents page, or open one from Overview.
        </p>
      </div>
    );
  }
  if (!run) {
    const showError = failures >= 4;
    return (
      <div className="flex flex-col gap-6">
        <WorkflowHero />
        <p className={`text-body-md ${showError ? "text-bad" : "text-light-on-surface-variant"}`}>
          {showError ? (loadError ?? "Could not load this run.") : "Loading run..."}
        </p>
      </div>
    );
  }

  const isActive = ACTIVE.includes(run.status);
  const doneCount = run.status === "completed" ? TOTAL_STAGES : Math.max(0, run.stage_index - 1);
  const failedRun = run.status === "failed" || run.status === "interrupted";
  const pill = failedRun
    ? { cls: "bg-bad text-on-bad", icon: null, text: run.status === "failed" ? "Failed" : "Interrupted" }
    : isActive
      ? {
          cls: "bg-info text-on-info",
          icon: <RefreshCw size={14} aria-hidden="true" />,
          text: `Stage ${Math.min(Math.max(run.stage_index, 1), TOTAL_STAGES)} of ${TOTAL_STAGES} · ${
            run.status === "running" ? "Running" : run.status === "planning" ? "Planning" : "Awaiting approval"
          }`,
        }
      : { cls: "bg-good text-on-good", icon: <Check size={14} aria-hidden="true" />, text: "Completed" };
  const hasUnverified = run.steps.some((s) => s.status === "warning" && s.role === "GROUNDEDNESS-CHECKER");

  return (
    <div className="relative flex flex-col gap-6">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 rounded-sm bg-light-primary px-4 py-2 text-body-md text-light-on-primary shadow-lg">
          {toast}
        </div>
      )}

      <WorkflowHero
        aside={
          <span className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 font-label text-label-md ${pill.cls}`}>
            {pill.icon}
            {pill.text}
          </span>
        }
      >
        <div className="flex flex-col gap-3 rounded-md bg-light-primary-container p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="max-w-3xl truncate font-title text-title-md text-hero-ink" title={run.query}>
              Task: {run.query}
            </p>
            <span className="font-mono text-mono-md tabular-nums text-hero-muted">
              {run.id.slice(0, 8)} · {describeRun(run)}
            </span>
          </div>
          <div className="flex gap-2" aria-label="Workflow stages progress">
            {Array.from({ length: TOTAL_STAGES }, (_, i) => (
              <div
                key={i}
                className={`h-1.5 flex-1 rounded-full ${
                  i < doneCount
                    ? "bg-good"
                    : run.status === "failed" && i === doneCount
                      ? "bg-bad"
                      : isActive && i === doneCount
                        ? "animate-pulse bg-info"
                        : "bg-hero-muted opacity-30"
                }`}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {STAGE_ORDER.map((stage, i) => (
              <span
                key={stage}
                className={`hidden flex-1 truncate font-label text-label-md sm:block ${
                  i === doneCount && isActive ? "text-hero-ink" : "text-hero-muted"
                }`}
              >
                {i + 1}. {stageLabel(stage)}
              </span>
            ))}
          </div>
        </div>
      </WorkflowHero>

      {run.error && (
        <p role="alert" className="rounded-md bg-light-error-container px-4 py-3 text-body-md text-light-on-error-container">
          {run.error}
        </p>
      )}
      {(actionError || (loadError && failures >= 4)) && (
        <p role="alert" className="rounded-md bg-warn/10 px-4 py-3 text-body-md text-warn">
          {actionError ?? loadError}
        </p>
      )}

      <section aria-label="Workflow execution and report" className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-7">
          <article className="flex flex-col gap-4 rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-6">
            <header className="flex items-center justify-between gap-3">
              <h2 className="font-title text-title-lg text-light-on-surface">Generated Research Plan</h2>
              <span className={`shrink-0 rounded-full px-2.5 py-1 font-label text-label-sm uppercase tracking-wider ${
                failedRun ? "bg-bad text-on-bad" : isActive ? "bg-info text-on-info" : "bg-good text-on-good"
              }`}>
                {run.status.replaceAll("_", " ")}
              </span>
            </header>

            {editing ? (
              <div className="flex flex-col gap-2">
                {draft.map((step, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <span className="w-5 shrink-0 pt-2 font-mono text-mono-md text-light-on-surface-variant">{idx + 1}.</span>
                    <textarea
                      rows={2}
                      value={step}
                      onChange={(e) => setDraft((d) => d.map((x, i) => (i === idx ? e.target.value : x)))}
                      className="flex-1 rounded-sm border border-light-outline-variant bg-light-surface-container-high px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    />
                    <button
                      type="button"
                      onClick={() => setDraft((d) => d.filter((_, i) => i !== idx))}
                      className="px-1 pt-2 text-light-on-surface-variant hover:text-bad"
                      aria-label="Remove step"
                    >
                      ✕
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setDraft((d) => [...d, ""])}
                  className="w-fit font-label text-label-md text-light-tertiary hover:underline"
                >
                  + Add step
                </button>
              </div>
            ) : run.plan.length === 0 ? (
              <p className="text-body-md italic text-light-on-surface-variant">Waiting for agents to draft plan...</p>
            ) : (
              <ol className="flex list-inside list-decimal flex-col gap-2.5 text-body-md text-light-on-surface-variant">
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
                      className="rounded-sm bg-good px-4 py-2 font-label text-label-lg text-on-good transition-opacity hover:opacity-90 disabled:opacity-60"
                    >
                      {saving ? "Saving..." : "Save changes"}
                    </button>
                    <button
                      onClick={() => setEditing(false)}
                      disabled={saving}
                      className="rounded-sm border border-light-outline-variant px-4 py-2 font-label text-label-lg text-light-on-surface hover:bg-light-surface-container"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    onClick={startEdit}
                    disabled={run.plan.length === 0}
                    className="rounded-sm border border-light-outline-variant px-4 py-2 font-label text-label-lg text-light-on-surface hover:bg-light-surface-container disabled:opacity-50"
                  >
                    Edit plan
                  </button>
                )}
                <button
                  onClick={handleApprove}
                  disabled={approving || saving}
                  className="rounded-sm bg-light-primary px-4 py-2 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container disabled:opacity-60"
                >
                  {approving ? "Approving..." : "Approve & Run"}
                </button>
              </div>
            )}
          </article>

          <article className="flex flex-col gap-5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-6">
            <header className="flex items-center justify-between gap-3 border-b border-light-outline-variant pb-4">
              <h2 className="font-title text-title-lg text-light-on-surface">Live Agent Execution Trace</h2>
              <span className="font-mono text-mono-md tabular-nums text-light-on-surface-variant">
                {run.steps.length} step{run.steps.length === 1 ? "" : "s"} logged
              </span>
            </header>
            <div className="relative flex flex-col gap-6 pl-7 before:absolute before:inset-y-2 before:left-2.5 before:w-px before:bg-light-outline-variant">
              {run.steps.length === 0 && (
                <p className="text-body-md italic text-light-on-surface-variant">No agent actions recorded yet.</p>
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
                  time="live"
                  description="This keeps running on the server even if you leave this page."
                />
              )}
            </div>
          </article>
        </div>

        <aside className="sticky top-4 flex max-h-[800px] flex-col overflow-hidden rounded-md border border-light-outline-variant bg-light-surface-container-lowest lg:col-span-5">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant bg-light-surface-container-low px-5 py-4">
            <div className="flex items-center gap-2">
              <FileText size={18} className="text-light-tertiary" />
              <span className="font-mono text-mono-md text-light-on-surface">output.md</span>
            </div>
            {hasUnverified && (
              <span className="rounded-full bg-warn px-2.5 py-0.5 font-label text-label-sm text-on-warn">
                Unverified citations present
              </span>
            )}
          </header>

          <ReportView run={run} onSaved={(text) => setRun({ ...run, report: text })} />

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-light-outline-variant px-5 py-3 text-label-md text-light-on-surface-variant">
            <span>{describeRun(run)}</span>
            <div className="flex gap-2">
              <button
                onClick={handleCopy}
                disabled={!report}
                className="inline-flex items-center gap-1 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 font-label text-label-md text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Copy size={14} /> Copy MD
              </button>
              <button
                onClick={handleDownload}
                disabled={!report}
                className="inline-flex items-center gap-1 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 font-label text-label-md text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download size={14} /> .md
              </button>
              <button
                onClick={handleExportPDF}
                disabled={!report}
                className="inline-flex items-center gap-1 rounded-sm bg-light-primary px-2.5 py-1.5 font-label text-label-md text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download size={14} /> Export PDF
              </button>
            </div>
          </footer>
        </aside>
      </section>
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
  const dot =
    status === "success" ? "bg-good text-on-good" : status === "warning" ? "bg-warn text-on-warn" : "bg-info text-on-info";
  const tagStyle =
    tagType === "success" ? "bg-good text-on-good" : tagType === "warning" ? "bg-warn text-on-warn" : "bg-info text-on-info";

  return (
    <div className="relative flex flex-col gap-1.5">
      <span className={`absolute -left-7 top-1 flex h-5 w-5 items-center justify-center rounded-full ${dot}`}>
        {status === "pending" ? <Hourglass size={11} aria-hidden="true" /> : <Check size={12} aria-hidden="true" />}
      </span>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-mono-md uppercase text-light-on-surface-variant">{role}</span>
          {tag && <span className={`rounded-full px-2 py-0.5 font-label text-label-sm ${tagStyle}`}>{tag}</span>}
        </div>
        <span className="font-mono text-mono-md tabular-nums text-light-on-surface-variant">{time}</span>
      </div>
      <h3 className="font-title text-title-md text-light-on-surface">{title}</h3>
      <p className="text-body-md text-light-on-surface-variant">{description}</p>
    </div>
  );
}
