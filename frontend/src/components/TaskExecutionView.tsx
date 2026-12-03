"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FileText, Copy, Download, PlayCircle, RotateCcw } from "lucide-react";
import {
  approveRun,
  createRun,
  isActiveStatus,
  retryRun,
  type ResearchTraceStep,
  type Run,
} from "@/lib/api";
import { useRun } from "@/hooks/useRuns";

type StepStatus = ResearchTraceStep["status"] | "error";
type StepTone = NonNullable<ResearchTraceStep["tagType"]> | "error";

export function TaskExecutionView() {
  const router = useRouter();
  const sessionId = useSearchParams().get("session");
  const { run, error: loadError, loading, refresh } = useRun(sessionId);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!sessionId) {
    return (
      <div className="rounded-xl border border-[#1e2330] bg-[#10131E] p-8 text-center text-sm text-slate-400">
        No run selected. Start one from{" "}
        <Link href="/agents" className="text-indigo-400 hover:text-indigo-300">Agents</Link>, or open a
        past run from the{" "}
        <Link href="/overview" className="text-indigo-400 hover:text-indigo-300">Overview</Link>.
      </div>
    );
  }

  if (!run) {
    return (
      <div className="rounded-xl border border-[#1e2330] bg-[#10131E] p-8 text-center text-sm text-slate-400">
        {loading && "Loading run..."}
        {!loading && (
          <>
            <p role="alert" className="text-rose-400">Could not load this run: {loadError}</p>
            <p className="mt-2">
              <Link href="/overview" className="text-indigo-400 hover:text-indigo-300">Back to Overview</Link>
            </p>
          </>
        )}
      </div>
    );
  }

  const active = isActiveStatus(run.status);
  const awaitingApproval = run.status === "awaiting_approval";
  const broken = run.status === "failed" || run.status === "interrupted";
  const completed = run.status === "completed";
  const failedLabel = run.error_stage_label ?? "an unknown stage";

  const act = async (action: () => Promise<Run>) => {
    setBusy(true);
    setActionError(null);
    try {
      await action();
      refresh();
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "That did not work. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const runAgain = () =>
    act(async () => {
      const fresh = await createRun(run.query);
      router.push(`/workflows?session=${encodeURIComponent(fresh.id)}`);
      return fresh;
    });

  const headline = awaitingApproval
    ? "Plan ready. Waiting for your approval to continue."
    : run.status === "planning"
      ? "Planning your research..."
      : run.status === "running"
        ? `Running: ${run.stage_label ?? "agent"} (stage ${run.stage_index} of ${run.stage_total})`
        : completed
          ? "Execution complete."
          : run.status === "interrupted"
            ? `Interrupted at ${failedLabel}. The server restarted.`
            : `Failed at ${failedLabel}.`;

  const dotClass = active
    ? "bg-amber-500 animate-pulse shadow-[0_0_8px_rgba(245,158,11,0.6)]"
    : broken
      ? "bg-rose-500"
      : awaitingApproval
        ? "bg-indigo-500"
        : "bg-emerald-500";

  const badge = awaitingApproval
    ? { text: "Awaiting Approval", cls: "bg-indigo-500/20 text-indigo-400" }
    : active
      ? { text: "Executing", cls: "bg-amber-500/20 text-amber-500" }
      : broken
        ? { text: run.status === "failed" ? "Failed" : "Interrupted", cls: "bg-rose-500/20 text-rose-400" }
        : { text: "Completed", cls: "bg-emerald-500/20 text-emerald-500" };

  const hasUnverified = run.steps.some(
    (step) => step.status === "warning" && step.role === "GROUNDEDNESS-CHECKER",
  );

  return (
    <div className="w-full max-w-6xl mt-4 relative">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 gap-4">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center gap-3">
            <div className={`w-2.5 h-2.5 shrink-0 rounded-full ${dotClass}`}></div>
            <h2 className="text-xl font-semibold text-white truncate max-w-xl">Task: {run.query}</h2>
          </div>
          <p className="text-slate-500 text-sm ml-5">{headline}</p>
        </div>

        <div className="flex items-center gap-3 self-start shrink-0">
          <button
            onClick={() => void runAgain()}
            disabled={busy}
            className="px-4 py-2 rounded-lg bg-indigo-600/10 text-indigo-400 border border-indigo-600/30 hover:bg-indigo-600 hover:text-white disabled:opacity-50 transition-colors text-sm font-medium flex items-center gap-2"
          >
            <PlayCircle size={14} /> Run again
          </button>
        </div>
      </div>

      <StageProgress run={run} />

      {broken && (
        <div role="alert" className="mb-5 rounded-lg border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <p className="font-semibold text-rose-300">
            {run.status === "failed" ? "Failed" : "Interrupted"} at {failedLabel}
            {" "}(stage {run.stage_index} of {run.stage_total})
          </p>
          {run.error && <p className="mt-1 text-rose-300/90">{run.error}</p>}
          <p className="mt-2 text-xs text-rose-300/70">
            Earlier stages are saved. Retry continues from {failedLabel} and does not repeat them.
          </p>
          <button
            onClick={() => void act(() => retryRun(run.id))}
            disabled={busy}
            className="mt-3 px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-2 transition-colors"
          >
            <RotateCcw size={13} /> Retry from {failedLabel}
          </button>
        </div>
      )}
      {actionError && (
        <p role="alert" className="mb-5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          {actionError}
        </p>
      )}
      {loadError && (
        <p role="alert" className="mb-5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          Lost contact with the server ({loadError}). Retrying... your run keeps going on the server.
        </p>
      )}

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-8">
        {/* Left Column: Trace */}
        <div className="flex flex-col gap-8">
          {/* Research Plan */}
          <div className="bg-[#10131E] border border-[#1e2330] rounded-xl p-5">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-semibold text-slate-200">Generated Research Plan</h3>
              <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded ${badge.cls}`}>
                {badge.text}
              </span>
            </div>

            {run.plan.length === 0 ? (
              <p className="text-sm text-slate-500 italic">
                {broken ? "No plan was produced." : "Waiting for agents to draft plan..."}
              </p>
            ) : (
              <ol className="list-decimal list-inside text-sm text-slate-400 space-y-2 mb-4">
                {run.plan.map((stepItem, idx) => (
                  <li key={idx}>{stepItem}</li>
                ))}
              </ol>
            )}

            <div className="flex gap-3">
              <button
                disabled
                className="px-3 py-1.5 rounded bg-[#1A1F2C] border border-[#2A3143] text-xs font-medium text-slate-500 cursor-not-allowed"
              >
                Edit Plan
              </button>
              {awaitingApproval && (
                <button
                  onClick={() => void act(() => approveRun(run.id))}
                  disabled={busy}
                  className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium transition-colors"
                >
                  Approve &amp; Run
                </button>
              )}
            </div>
          </div>

          {/* Execution Trace Timeline */}
          <div>
            <h3 className="font-semibold text-slate-200 mb-4">Live Agent Execution Trace</h3>
            <div className="relative pl-6 space-y-8 before:absolute before:inset-y-0 before:left-2.5 before:w-px before:bg-[#212638]">
              {run.steps.length === 0 && !active && !broken && (
                <p className="text-sm text-slate-500 italic">No agent actions recorded yet.</p>
              )}

              {run.steps.map((step, idx) => (
                <TraceStep
                  key={idx}
                  status={step.status}
                  title={step.title}
                  role={step.role}
                  tag={step.tag}
                  tagType={step.tagType}
                  time={step.duration_s !== undefined ? `${step.duration_s}s` : ""}
                  description={step.description}
                />
              ))}

              {active && (
                <TraceStep
                  status="pending"
                  title={`${run.stage_label ?? "Agent"} working...`}
                  role="ORCHESTRATOR"
                  tag="Processing"
                  tagType="neutral"
                  time=""
                  description={`Stage ${run.stage_index} of ${run.stage_total}. This keeps running on the server if you leave this page.`}
                />
              )}

              {broken && (
                <TraceStep
                  status="error"
                  title={`${failedLabel} ${run.status === "failed" ? "failed" : "was interrupted"}`}
                  role="ORCHESTRATOR"
                  tag={run.status === "failed" ? "Failed" : "Interrupted"}
                  tagType="error"
                  time=""
                  description={run.error ?? "The run stopped here."}
                />
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Report Preview */}
        <div>
          <div className="bg-[#10131E] border border-[#1e2330] rounded-xl flex flex-col h-full overflow-hidden max-h-[800px] sticky top-4">
            <div className="p-4 border-b border-[#1e2330] flex items-center justify-between bg-[#151926]">
              <div className="flex items-center gap-2">
                <FileText size={16} className="text-indigo-400" />
                <span className="text-sm font-medium text-slate-200">output.md</span>
              </div>
              {hasUnverified && (
                <span className="text-[10px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                  Unverified citations present
                </span>
              )}
            </div>

            <div className="p-5 flex-1 overflow-y-auto whitespace-pre-wrap text-sm text-slate-300 leading-relaxed font-mono">
              {!run.report ? (
                <div className="flex items-center justify-center h-full text-slate-600 text-center">
                  {broken
                    ? "The report could not be completed. Retry the run to continue."
                    : awaitingApproval
                      ? "The report will appear here after you approve the plan."
                      : "Report generation in progress..."}
                </div>
              ) : (
                <div>{run.report}</div>
              )}
            </div>

            <div className="p-4 border-t border-[#1e2330] flex items-center justify-between text-slate-500 text-xs">
              <span>{completed ? "Completed" : broken ? "Stopped" : awaitingApproval ? "Waiting" : "Drafting..."}</span>
              <div className="flex gap-2">
                <button className="flex items-center gap-1.5 px-3 py-1.5 rounded hover:bg-[#1A1F2C] hover:text-slate-300 transition-colors border border-transparent hover:border-[#212638]">
                  <Copy size={13} /> Copy MD
                </button>
                <button className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white transition-colors">
                  <Download size={13} /> Export report
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StageProgress({ run }: { run: Run }) {
  const failed = run.status === "failed" || run.status === "interrupted";
  const done = run.status === "completed";
  return (
    <div className="mb-6" aria-label="Progress through the agent stages">
      <div className="flex gap-1.5">
        {Array.from({ length: run.stage_total }, (_, i) => {
          const position = i + 1;
          let color = "bg-[#1e2330]";
          if (done || position < run.stage_index) color = "bg-emerald-500";
          else if (position === run.stage_index) {
            color = failed
              ? "bg-rose-500"
              : run.status === "awaiting_approval"
                ? "bg-indigo-500"
                : "bg-amber-500 animate-pulse";
          }
          return <div key={position} className={`h-1.5 flex-1 rounded-full ${color}`} />;
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {done
          ? `All ${run.stage_total} stages finished`
          : `Stage ${run.stage_index} of ${run.stage_total}${run.stage_label ? `: ${run.stage_label}` : ""}`}
      </p>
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
  status: StepStatus;
  title: string;
  role: string;
  tag: string;
  time: string;
  description: string;
  tagType?: StepTone;
}) {
  const dot = (ring: string, fill: string, extra = "") => (
    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center relative z-10 box-content -ml-2.5 ${ring} ${extra}`}>
      <div className={`w-2 h-2 rounded-full ${fill}`}></div>
    </div>
  );

  const icon =
    status === "success"
      ? dot("bg-emerald-600/20 border-emerald-500", "bg-emerald-400", "shadow-[0_0_10px_rgba(16,185,129,0.3)]")
      : status === "warning"
        ? dot("bg-amber-500/20 border-amber-500", "bg-amber-400", "shadow-[0_0_10px_rgba(245,158,11,0.3)]")
        : status === "error"
          ? dot("bg-rose-500/20 border-rose-500", "bg-rose-400", "shadow-[0_0_10px_rgba(244,63,94,0.3)]")
          : dot("bg-slate-700/50 border-slate-500", "bg-slate-400 animate-pulse");

  const tagStyle = {
    success: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    warning: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    neutral: "bg-slate-700/50 text-slate-300 border-slate-600",
    error: "bg-rose-500/10 text-rose-400 border-rose-500/20",
  }[tagType];

  return (
    <div className="relative">
      <div className="absolute -left-[27px] rtl:-right-[27px] top-1">{icon}</div>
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
            {time && <span className="text-xs text-slate-500">{time}</span>}
          </div>
        </div>
        <p className="text-sm text-slate-400 leading-relaxed pr-12">{description}</p>
      </div>
    </div>
  );
}
