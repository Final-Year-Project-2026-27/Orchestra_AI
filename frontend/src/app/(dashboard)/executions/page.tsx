"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, ShieldAlert } from "lucide-react";
import { PageHero } from "@/components/PageHero";
import {
  approveRun,
  fetchRuns,
  formatRelativeTime,
  parseUtcTimestamp,
  stageLabel,
  type RunSummary,
} from "@/lib/api";

type ApprovalPolicy = "ask" | "always-pass";

const APPROVAL_POLICY_KEY = "orchestra.ai.execution-approval-policy";

function isApprovalPolicy(value: string | null): value is ApprovalPolicy {
  return value === "ask" || value === "always-pass";
}

export default function ExecutionsPage() {
  const [approvalPolicy, setApprovalPolicy] = useState<ApprovalPolicy>("ask");
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [preferenceError, setPreferenceError] = useState<string | null>(null);
  const [runs, setRuns] = useState<RunSummary[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [approvalError, setApprovalError] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const loadRuns = useCallback(async () => {
    try {
      setRuns(await fetchRuns(30));
      setLoadError(null);
    } catch (error) {
      console.error("Could not load approval gates", error);
      setLoadError(error instanceof Error ? error.message : "Approval gates could not be loaded.");
      setRuns([]);
    }
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(APPROVAL_POLICY_KEY);
      if (isApprovalPolicy(saved)) setApprovalPolicy(saved);
    } catch (error) {
      console.error("Could not load approval policy", error);
      setPreferenceError("Your approval preference could not be loaded.");
    } finally {
      setPreferencesLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!preferencesLoaded) return;
    try {
      window.localStorage.setItem(APPROVAL_POLICY_KEY, approvalPolicy);
      setPreferenceError(null);
    } catch (error) {
      console.error("Could not save approval policy", error);
      setPreferenceError("Your approval preference could not be saved.");
    }
  }, [approvalPolicy, preferencesLoaded]);

  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  const gateRuns = useMemo(() => {
    if (!runs) return [];
    return runs
      .filter((run) => run.status !== "planning")
      .sort((a, b) => {
        const approvalOrder = Number(a.status === "awaiting_approval") - Number(b.status === "awaiting_approval");
        if (approvalOrder !== 0) return -approvalOrder;
        return (parseUtcTimestamp(b.created_at) ?? 0) - (parseUtcTimestamp(a.created_at) ?? 0);
      });
  }, [runs]);

  const handleApprove = async (run: RunSummary) => {
    if (approvingId) return;
    setApprovingId(run.id);
    setApprovalError(null);
    try {
      await approveRun(run.id);
      setRuns((current) =>
        (current ?? []).map((item) =>
          item.id === run.id
            ? {
                ...item,
                status: "running",
                current_stage: item.current_stage ?? "researcher",
              }
            : item,
        ),
      );
    } catch (error) {
      console.error("Could not approve execution", error);
      setApprovalError(error instanceof Error ? error.message : "Could not approve this execution.");
    } finally {
      setApprovingId(null);
    }
  };

  const manualReview = approvalPolicy === "ask";

  return (
    <div className="space-y-6">
      <PageHero
        title="Execution Overrides"
        subtitle="Manage how the orchestrator handles critical operations and wait-steps during an active run."
        aside={
          <span
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 font-label text-label-md ${
              manualReview
                ? "bg-[#EAF4EE] text-[#1D6B45]"
                : "bg-[#FBF2E3] text-[#8A5A06]"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-current" aria-hidden="true" />
            {manualReview ? "Manual Review Enforced" : "Autonomous Mode Active"}
          </span>
        }
      />

      <section className="max-w-4xl overflow-hidden rounded-[12px] border border-[#D6D9DF] bg-white">
        <header className="flex items-start gap-4 border-b border-[#D6D9DF] p-5 sm:p-6">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#FBF2E3] text-[#8A5A06]">
            <ShieldAlert size={21} aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-headline text-title-lg text-[#18191D]">
              Human-in-the-loop Approval
            </h2>
            <p className="mt-1 text-body-md leading-6 text-[#62656D]">
              Choose whether the orchestrator pauses for your approval before continuing a
              destructive action or system-level override.
            </p>
          </div>
        </header>

        <div className="bg-[#FBFBFC] p-5 sm:p-6">
          <div className="overflow-hidden rounded-[10px] border border-[#D6D9DF] bg-white divide-y divide-[#D6D9DF]">
            <label
              className={`flex cursor-pointer items-start gap-4 p-4 transition-colors sm:p-5 ${
                manualReview ? "bg-[#F4F5F7]" : "hover:bg-[#FBFBFC]"
              }`}
            >
              <input
                type="radio"
                name="approval-policy"
                value="ask"
                checked={manualReview}
                onChange={() => setApprovalPolicy("ask")}
                className="mt-1 h-4 w-4 accent-[#1D6B45]"
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-3">
                  <span className="font-label text-label-lg text-[#18191D]">
                    Ask Everytime <span className="text-[#62656D]">(Recommended)</span>
                  </span>
                  {manualReview && <Check size={19} className="shrink-0 text-[#1D6B45]" />}
                </span>
                <span className="mt-1 block text-body-md leading-6 text-[#62656D]">
                  Pauses the execution trace until you manually approve the action.
                </span>
              </span>
            </label>
            <label
              className={`flex cursor-pointer items-start gap-4 p-4 transition-colors sm:p-5 ${
                !manualReview ? "bg-[#F4F5F7]" : "hover:bg-[#FBFBFC]"
              }`}
            >
              <input
                type="radio"
                name="approval-policy"
                value="always-pass"
                checked={!manualReview}
                onChange={() => setApprovalPolicy("always-pass")}
                className="mt-1 h-4 w-4 accent-[#8A5A06]"
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-3">
                  <span className="font-label text-label-lg text-[#18191D]">Always Pass</span>
                  {!manualReview && <Check size={19} className="shrink-0 text-[#8A5A06]" />}
                </span>
                <span className="mt-1 block text-body-md leading-6 text-[#62656D]">
                  Gives agents full autonomy and skips manual review.
                </span>
              </span>
            </label>
          </div>
          {preferenceError && (
            <p role="alert" className="mt-3 text-label-md text-[#B3261E]">
              {preferenceError}
            </p>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-[12px] border border-[#D6D9DF] bg-white">
        <header className="border-b border-[#D6D9DF] px-5 py-4 sm:px-6">
          <h2 className="font-headline text-title-lg text-[#18191D]">
            Pending &amp; Recent Approval Gates
          </h2>
          <p className="mt-1 text-body-md text-[#62656D]">
            Review runs waiting for approval and open the trace for completed gates.
          </p>
        </header>

        {approvalError && (
          <p role="alert" className="border-b border-[#D6D9DF] bg-[#FCEDEC] px-5 py-3 text-body-md text-[#B3261E] sm:px-6">
            {approvalError}
          </p>
        )}
        {loadError && (
          <p role="alert" className="border-b border-[#D6D9DF] bg-[#FCEDEC] px-5 py-3 text-body-md text-[#B3261E] sm:px-6">
            {loadError}
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#D6D9DF] bg-[#FBFBFC]">
                <th className="px-5 py-3 font-label text-label-sm text-[#62656D] sm:px-6">Execution Run</th>
                <th className="px-5 py-3 font-label text-label-sm text-[#62656D]">Gate Trigger</th>
                <th className="px-5 py-3 font-label text-label-sm text-[#62656D]">Status</th>
                <th className="px-5 py-3 text-right font-label text-label-sm text-[#62656D] sm:px-6">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D6D9DF]">
              {runs === null && (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-body-md text-[#62656D]">
                    Loading approval gates…
                  </td>
                </tr>
              )}
              {runs !== null && gateRuns.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-body-md text-[#62656D]">
                    No pending or recent approval gates.
                  </td>
                </tr>
              )}
              {gateRuns.map((run) => {
                const awaiting = run.status === "awaiting_approval";
                const trigger = run.current_stage
                  ? stageLabel(run.current_stage)
                  : run.failed_stage
                    ? stageLabel(run.failed_stage)
                    : "Approval checkpoint";
                return (
                  <tr key={run.id} className="transition-colors hover:bg-[#F4F5F7]">
                    <td className="max-w-[360px] px-5 py-4 sm:px-6">
                      <p className="truncate font-label text-label-lg text-[#18191D]" title={run.query}>
                        {run.query}
                      </p>
                      <p className="mt-1 font-mono text-mono-md tabular-nums text-[#62656D]">
                        {run.id} · {formatRelativeTime(run.created_at)}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-body-md text-[#62656D]">{trigger}</td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 font-label text-label-sm ${
                          awaiting
                            ? "bg-[#FBF2E3] text-[#8A5A06]"
                            : "bg-[#EAF4EE] text-[#1D6B45]"
                        }`}
                      >
                        {awaiting ? "Awaiting Approval" : "Approved"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right sm:px-6">
                      {awaiting ? (
                        <button
                          type="button"
                          onClick={() => void handleApprove(run)}
                          disabled={approvingId !== null}
                          className="whitespace-nowrap rounded-[9px] bg-[#18191D] px-3.5 py-2 font-label text-label-md text-white transition-colors hover:bg-[#2C2E34] disabled:cursor-wait disabled:opacity-60"
                        >
                          {approvingId === run.id ? "Approving…" : "Approve & Run"}
                        </button>
                      ) : (
                        <Link
                          href={`/workflows?runId=${encodeURIComponent(run.id)}`}
                          className="whitespace-nowrap rounded-[9px] border border-[#D6D9DF] px-3.5 py-2 font-label text-label-md text-[#18191D] transition-colors hover:bg-[#F4F5F7]"
                        >
                          View Trace
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {runs !== null && gateRuns.length > 0 && (
          <p className="border-t border-[#D6D9DF] px-5 py-3 font-mono text-mono-md tabular-nums text-[#62656D] sm:px-6">
            {gateRuns.length} recent {gateRuns.length === 1 ? "gate" : "gates"}
          </p>
        )}
      </section>
    </div>
  );
}
