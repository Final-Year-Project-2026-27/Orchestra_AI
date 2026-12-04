"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { exportReportPdf } from "@/lib/exportPdf";
import {
  FileText,
  Copy,
  Download,
  PlayCircle,
  Pause,
} from "lucide-react";
import {
  API_BASE_URL,
  type ResearchSession,
  type ResearchTraceStep,
} from "@/lib/api";
import { getFirebaseIdToken } from "@/lib/firebase";
import {
  getResearchSessionsSnapshot,
  getServerResearchSessionsSnapshot,
  subscribeToResearchSessions,
  updateResearchSession,
} from "@/lib/research-sessions";

type TraceStepData = ResearchTraceStep;
type OrchestrationEvent =
  | { type: "plan"; data: string[] }
  | { type: "awaiting_approval"; data: { thread_id: string } }
  | { type: "step"; data: TraceStepData }
  | { type: "report"; data: string }
  | { type: "error"; data: string }
  | { type: "done" };

async function readOrchestrationEvents(
  response: Response,
  onEvent: (event: OrchestrationEvent) => void,
) {
  if (!response.ok) {
    throw new Error(`Orchestration request failed: ${response.status}`);
  }
  if (!response.body) {
    throw new Error("The orchestration response did not include a stream.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const parseLine = (line: string) => {
    if (line.trim()) {
      const event = JSON.parse(line) as OrchestrationEvent;
      if (event.type === "error") {
        throw new Error(event.data);
      }
      onEvent(event);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    lines.forEach(parseLine);
  }

  buffer += decoder.decode();
  parseLine(buffer);
}

export function TaskExecutionView() {
  const searchParams = useSearchParams();
  const rawQuery = searchParams.get("q");
  const sessionId = searchParams.get("session");
  const sessionSnapshot = useSyncExternalStore(
    subscribeToResearchSessions,
    getResearchSessionsSnapshot,
    getServerResearchSessionsSnapshot,
  );
  const savedSession = sessionSnapshot.sessions.find((session) => session.id === sessionId) ?? null;

  const [isExecuting, setIsExecuting] = useState(false);
  const [plan, setPlan] = useState<string[]>([]);
  const [steps, setSteps] = useState<TraceStepData[]>([]);
  const [report, setReport] = useState<string | null>(null);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [awaitingApproval, setAwaitingApproval] = useState(false);
  const [executionError, setExecutionError] = useState<string | null>(null);
  const [persistenceError, setPersistenceError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const startedSession = useRef<string | null>(null);
  const query = rawQuery || savedSession?.query || "Waiting for prompt input...";
  const sessionFailed = savedSession?.status === "failed";
  const hasExistingThread = !!savedSession?.thread_id;
  const displayPlan = rawQuery ? plan : savedSession?.plan ?? plan;
  const displaySteps = rawQuery ? steps : savedSession?.steps ?? steps;
  const displayReport = rawQuery ? report : savedSession?.report || report;
  const displayIsExecuting = isExecuting && !hasExistingThread;
  const displayAwaitingApproval = rawQuery
    ? awaitingApproval
    : awaitingApproval || (!isExecuting && hasExistingThread && savedSession?.status === "running");
  const activeThreadId = rawQuery ? threadId : savedSession?.thread_id ?? threadId;
  const visiblePersistenceError = persistenceError ?? sessionSnapshot.error;

  // PDF Export handlers
  const handleCopy = async () => {
    if (!displayReport) return;
    await navigator.clipboard.writeText(displayReport);
    setToastMessage("Copied to clipboard!");
    setTimeout(() => setToastMessage(null), 2000);
  };

  const handleDownload = () => {
    if (!displayReport) return;
    const blob = new Blob([displayReport], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const filename = query.replace(/\s+/g, '-').toLowerCase() || 'report';
    a.download = `${filename}.md`;
    a.click();
    URL.revokeObjectURL(url);
    setToastMessage("Download started!");
    setTimeout(() => setToastMessage(null), 2000);
  };

  const handleExportPDF = () => {
  if (!displayReport) return;
  try {
    exportReportPdf(displayReport, query);
    setToastMessage("PDF downloaded!");
  } catch (error) {
    console.error("PDF export failed", error);
    setToastMessage("PDF export failed. Check the console.");
  }
  setTimeout(() => setToastMessage(null), 2500);
};

  const persistSession = useCallback((updates: Partial<ResearchSession>) => {
    if (!sessionId) return;
    try {
      updateResearchSession(sessionId, updates);
      setPersistenceError(null);
    } catch (error) {
      console.error("Could not save research session details", error);
      setPersistenceError("Session details could not be saved in this browser.");
    }
  }, [sessionId]);

  const startExecution = useCallback(async (promptQuery: string) => {
    setIsExecuting(true);
    setPlan([]);
    setSteps([]);
    setReport(null);
    setAwaitingApproval(false);
    setThreadId(null);
    setExecutionError(null);
    persistSession({
      query: promptQuery,
      status: "running",
      plan: [],
      steps: [],
      report: "",
      thread_id: undefined,
      error: undefined,
    });

    try {
      const response = await fetch(`${API_BASE_URL}/api/orchestrate/start`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${await getFirebaseIdToken()}`,
        },
        body: JSON.stringify({ query: promptQuery }),
      });

      let receivedApprovalRequest = false;
      await readOrchestrationEvents(response, (event) => {
        if (event.type === "plan") {
          setPlan(event.data);
          persistSession({ plan: event.data });
        } else if (event.type === "awaiting_approval") {
          receivedApprovalRequest = true;
          setThreadId(event.data.thread_id);
          setAwaitingApproval(true);
          setIsExecuting(false);
          persistSession({ thread_id: event.data.thread_id, status: "running" });
        }
      });
      if (!receivedApprovalRequest) {
        throw new Error("The orchestration ended before it was ready for approval.");
      }
    } catch (error) {
      console.error("Execution error", error);
      setIsExecuting(false);
      setAwaitingApproval(false);
      const message = error instanceof Error ? error.message : "The orchestration failed.";
      setExecutionError(message);
      persistSession({ status: "failed", error: message });
    }
  }, [persistSession]);

  useEffect(() => {
    if (!rawQuery) return;
    const runKey = sessionId ?? rawQuery;
    if (startedSession.current === runKey) return;
    
    // If session already has thread_id, don't restart - let user click Approve/Resume
    if (savedSession?.thread_id) {
      setThreadId(savedSession.thread_id);
      setAwaitingApproval(true);
      return;
    }
    
    startedSession.current = runKey;
    startExecution(rawQuery);
  }, [rawQuery, sessionId, startExecution, savedSession]);

  const approveAndRun = async () => {
    if (!activeThreadId) return;
    setAwaitingApproval(false);
    setIsExecuting(true);
    setExecutionError(null);
    persistSession({ status: "running", thread_id: activeThreadId });

    try {
      const response = await fetch(`${API_BASE_URL}/api/orchestrate/resume`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${await getFirebaseIdToken()}`,
        },
        body: JSON.stringify({ thread_id: activeThreadId }),
      });

      let recordedSteps = displaySteps;
      let completed = false;
      await readOrchestrationEvents(response, (event) => {
        if (event.type === "step") {
          recordedSteps = [...recordedSteps, event.data];
          setSteps(recordedSteps);
          persistSession({ steps: recordedSteps });
        } else if (event.type === "report") {
          setReport(event.data);
          persistSession({ report: event.data });
        } else if (event.type === "done") {
          completed = true;
          setIsExecuting(false);
          setThreadId(null);
          persistSession({ status: "completed", thread_id: undefined, error: undefined });
        }
      });
      if (!completed) {
        throw new Error("The orchestration ended before it reported completion.");
      }
    } catch (error) {
      console.error("Execution error", error);
      setIsExecuting(false);
      const message = error instanceof Error ? error.message : "The orchestration failed.";
      setExecutionError(message);
      persistSession({ status: "failed", error: message });
    }
  };

  return (
    <div className="w-full max-w-6xl mt-4 relative">
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-lg bg-slate-800 border border-slate-600 px-4 py-2 text-sm text-slate-100 shadow-lg">
          {toastMessage}
        </div>
      )}
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3">
             <div className={`w-2.5 h-2.5 rounded-full ${
               displayIsExecuting
                 ? 'bg-amber-500 animate-pulse shadow-[0_0_8px_rgba(245,158,11,0.6)]'
                 : sessionFailed
                   ? 'bg-rose-500'
                   : 'bg-emerald-500'
             }`}></div>
             <h2 className="text-xl font-semibold text-white truncate max-w-xl">
               Task: {query}
             </h2>
          </div>
          <p className="text-slate-500 text-sm ml-5">
            {displayAwaitingApproval
              ? 'Plan ready — waiting for your approval to continue.'
              : displayIsExecuting
              ? 'Agents are currently orchestrating this workflow...'
              : sessionFailed
              ? 'This research session failed.'
              : savedSession?.status === "running"
              ? 'This session is marked as running.'
              : 'Execution complete.'}
          </p>
        </div>

        <div className="flex items-center gap-3 self-start shrink-0">
          <button className="px-4 py-2 rounded-lg border border-[#212638] text-slate-300 hover:text-white transition-colors text-sm font-medium flex items-center gap-2">
            <Pause size={14} /> {displayIsExecuting ? "Pause Executor" : "Resume Executor"}
          </button>
          <button
            onClick={() => startExecution(query)}
            className="px-4 py-2 rounded-lg bg-indigo-600/10 text-indigo-400 border border-indigo-600/30 hover:bg-indigo-600 hover:text-white transition-colors text-sm font-medium flex items-center gap-2"
          >
            <PlayCircle size={14} /> Force Restart
          </button>
        </div>
      </div>

      {executionError && (
        <p role="alert" className="mb-5 rounded-lg border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {executionError}
        </p>
      )}
      {visiblePersistenceError && (
        <p role="alert" className="mb-5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          {visiblePersistenceError}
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
              <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded ${
                displayAwaitingApproval ? 'bg-indigo-500/20 text-indigo-400' :
                displayIsExecuting ? 'bg-amber-500/20 text-amber-500' :
                sessionFailed ? 'bg-rose-500/20 text-rose-400' :
                savedSession?.status === "completed" ? 'bg-emerald-500/20 text-emerald-500' : 'bg-amber-500/20 text-amber-500'
              }`}>
                {displayAwaitingApproval
                  ? 'Awaiting Approval'
                  : displayIsExecuting
                    ? 'Executing'
                    : sessionFailed
                      ? 'Failed'
                      : savedSession?.status === "completed"
                        ? 'Completed'
                        : 'Running'}
              </span>
            </div>

            {displayPlan.length === 0 ? (
              <p className="text-sm text-slate-500 italic">Waiting for agents to draft plan...</p>
            ) : (
              <ol className="list-decimal list-inside text-sm text-slate-400 space-y-2 mb-4 animate-in fade-in">
                {displayPlan.map((stepItem, idx) => (
                  <li key={idx}>{stepItem}</li>
                ))}
              </ol>
            )}

            <div className="flex gap-3">
              <button disabled className="px-3 py-1.5 rounded bg-[#1A1F2C] border border-[#2A3143] text-xs font-medium text-slate-500 cursor-not-allowed">
                Edit Plan
              </button>
              {displayAwaitingApproval && (
                <button
                  onClick={approveAndRun}
                  className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors"
                >
                  Approve & Run
                </button>
              )}
            </div>
          </div>

          {/* Execution Trace Timeline */}
          <div>
            <h3 className="font-semibold text-slate-200 mb-4">Live Agent Execution Trace</h3>
            <div className="relative pl-6 space-y-8 before:absolute before:inset-y-0 before:left-2.5 before:w-px before:bg-[#212638]">

              {displaySteps.length === 0 && (
                 <p className="text-sm text-slate-500 italic">No agent actions recorded yet.</p>
              )}

              {displaySteps.map((step, idx) => (
                <TraceStep
                  key={idx}
                  status={step.status}
                  title={step.title}
                  role={step.role}
                  tag={step.tag}
                  tagType={step.tagType}
                  time="Now"
                  description={step.description}
                />
              ))}

              {displayIsExecuting && (
                 <TraceStep
                    status="pending"
                    title="Agent Working..."
                    role="ORCHESTRATOR"
                    tag="Processing"
                    tagType="neutral"
                    time="Now"
                    description="Waiting for next agent coordination block."
                 />
              )}
            </div>
          </div>
        </div>

        {/* Right Column: PDF/Markdown Preview */}
        <div>
          <div className="bg-[#10131E] border border-[#1e2330] rounded-xl flex flex-col h-full overflow-hidden max-h-[800px] sticky top-4">
            <div className="p-4 border-b border-[#1e2330] flex items-center justify-between bg-[#151926]">
              <div className="flex items-center gap-2">
                <FileText size={16} className="text-indigo-400" />
                <span className="text-sm font-medium text-slate-200">output.md</span>
              </div>
              {displaySteps.some(s => s.status === 'warning' && s.role === 'GROUNDEDNESS-CHECKER') && (
                <span className="text-[10px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                  Unverified citations present
                </span>
              )}
            </div>

            <div className="p-5 flex-1 overflow-y-auto whitespace-pre-wrap text-sm text-slate-300 leading-relaxed font-mono">
              {!displayReport ? (
                 <div className="flex items-center justify-center h-full text-slate-600">
                   {sessionFailed ? "The report could not be completed." : "Report generation in progress..."}
                 </div>
              ) : (
                <div className="animate-in fade-in">
                   {displayReport}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-[#1e2330] flex items-center justify-between text-slate-500 text-xs">
              <span>{sessionFailed ? "Failed" : savedSession?.status === "completed" ? "Completed" : "Drafting..."}</span>
              <div className="flex gap-2">
                <button 
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded hover:bg-[#1A1F2C] hover:text-slate-300 transition-colors border border-transparent hover:border-[#212638] disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={!displayReport}
                >
                  <Copy size={13} /> Copy MD
                </button>
                <button
                  onClick={handleDownload}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded hover:bg-[#1A1F2C] hover:text-slate-300 transition-colors border border-transparent hover:border-[#212638] disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={!displayReport}
                >
                  <Download size={13} /> .md
                </button>
                <button
                  onClick={handleExportPDF}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={!displayReport}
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
  const getIcon = () => {
    switch (status) {
      case "success":
        return (
          <div className="w-5 h-5 rounded-full bg-emerald-600/20 border-2 border-emerald-500 flex items-center justify-center relative z-10 box-content -ml-2.5 shadow-[0_0_10px_rgba(16,185,129,0.3)]">
            <div className="w-2 h-2 rounded-full bg-emerald-400"></div>
          </div>
        );
      case "warning":
        return (
          <div className="w-5 h-5 rounded-full bg-amber-500/20 border-2 border-amber-500 flex items-center justify-center relative z-10 box-content -ml-2.5 shadow-[0_0_10px_rgba(245,158,11,0.3)]">
            <div className="w-2 h-2 rounded-full bg-amber-400"></div>
          </div>
        );
      case "pending":
        return (
          <div className="w-5 h-5 rounded-full bg-slate-700/50 border-2 border-slate-500 flex items-center justify-center relative z-10 box-content -ml-2.5">
            <div className="w-2 h-2 rounded-full bg-slate-400 animate-pulse"></div>
          </div>
        );
    }
  };

  const getTagStyle = () => {
    switch (tagType) {
      case "success": return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
      case "warning": return "bg-amber-500/10 text-amber-400 border-amber-500/20";
      case "neutral": return "bg-slate-700/50 text-slate-300 border-slate-600";
    }
  };

  return (
    <div className="relative animate-in slide-in-from-left-4 fade-in duration-300">
      <div className="absolute -left-[27px] rtl:-right-[27px] top-1">
        {getIcon()}
      </div>
      <div>
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-baseline gap-2">
            <h4 className="text-slate-200 font-medium">{title}</h4>
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500">• {role}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${getTagStyle()}`}>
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