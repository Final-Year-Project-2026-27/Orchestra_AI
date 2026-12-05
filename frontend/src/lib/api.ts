import { getFirebaseIdToken } from "@/lib/firebase";

export const updateRunPlan = (id: string, plan: string[]) =>
  sendJson<{ id: string; plan: string[] }>("PATCH", `/api/runs/${id}/plan`, { plan });

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000"
).replace(/\/$/, "");

export type SourceRecord = {
  title?: string;
  url?: string;
  excerpt?: string;
  kind?: string;
};

export type ResearchTraceStep = {
  status: "success" | "warning" | "pending";
  title: string;
  role: string;
  tag: string;
  description: string;
  tagType?: "success" | "warning" | "neutral";
};

export type ResearchSession = {
  id: string;
  query: string;
  status: string;
  plan?: string[];
  steps?: ResearchTraceStep[];
  report?: string;
  thread_id?: string;
  document_id?: string;
  error?: string;
  sources?: SourceRecord[];
  created_at?: string;
  updated_at?: string;
};

export type KnowledgeDocument = {
  id: string;
  filename: string;
  collection: string;
  chunks: number;
  created_at?: string;
};

// Sends an authenticated request. A brand-new account's first token can be
// rejected for a moment, so on a 401 we wait 1s and retry once with a fresh token.
async function authedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const send = async (forceRefresh: boolean) => {
    const token = await getFirebaseIdToken(forceRefresh);
    return fetch(`${API_BASE_URL}${path}`, {
      ...init,
      cache: "no-store",
      headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` },
    });
  };

  // Retry network failures ("Failed to fetch") up to 3 times, 800ms apart
  const sendWithNetworkRetry = async (forceRefresh: boolean) => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await send(forceRefresh);
      } catch (error) {
        if (!(error instanceof TypeError)) throw error; // not a network error
        lastError = error;
        await new Promise((resolve) => setTimeout(resolve, 800));
      }
    }
    throw lastError;
  };

  let response = await sendWithNetworkRetry(false);
  if (response.status === 401) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    response = await sendWithNetworkRetry(true);
  }
  return response;
}

async function getJson<T>(path: string): Promise<T> {
  const response = await authedFetch(path);
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return (await response.json()) as T;
}

async function sendJson<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await authedFetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    let detail = "";
    try {
      const parsed = await response.json();
      detail = typeof parsed.detail === "string" ? parsed.detail : "";
    } catch {
      detail = "";
    }
    throw new Error(detail || `Request failed: ${response.status}`);
  }
  return (await response.json()) as T;
}

export async function fetchResearchSessions(limit = 5): Promise<ResearchSession[]> {
  const data = await getJson<{ executions?: ResearchSession[] }>("/api/executions");
  return (data.executions ?? []).slice(0, limit);
}

export async function fetchKnowledgeDocuments(limit = 5): Promise<KnowledgeDocument[]> {
  const data = await getJson<{ documents?: KnowledgeDocument[] }>("/api/documents");
  return (data.documents ?? []).slice(0, limit);
}

export function parseUtcTimestamp(value?: string | null): number | null {
  if (!value) return null;
  const normalized = value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
  const time = Date.parse(normalized);
  return Number.isNaN(time) ? null : time;
}

export function formatRelativeTime(value?: string | null): string {
  const time = parseUtcTimestamp(value);
  if (time === null) return "just now";
  const seconds = Math.max(0, Math.floor((Date.now() - time) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  return new Date(time).toLocaleDateString();
}

// ---------- Server-side runs (Supabase) ----------
export type RunStatus =
  | "planning"
  | "awaiting_approval"
  | "running"
  | "completed"
  | "failed"
  | "interrupted";

export type RunStep = {
  id: number;
  position: number;
  role: string;
  title: string;
  tag: string | null;
  tag_type: string | null;
  status: "success" | "warning" | "pending";
  description: string | null;
  duration_ms: number | null;
};

export type RunSummary = {
  id: string;
  query: string;
  status: RunStatus;
  current_stage: string | null;
  stage_index: number;
  failed_stage: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
  finished_at: string | null;
};

export type UnverifiedClaim = { claim: string; reason: string };

export type Run = RunSummary & {
  plan: string[];
  report: string | null;
  steps: RunStep[];
  unverified_claims: UnverifiedClaim[];
  groundedness_ok: boolean | null;
};

export const TOTAL_STAGES = 7;

const STAGE_LABELS: Record<string, string> = {
  planner: "Planner",
  researcher: "Researcher",
  fact_checker: "Fact-checker",
  contradiction_checker: "Contradiction checker",
  summarizer: "Summarizer",
  writer: "Writer",
  groundedness_checker: "Groundedness checker",
  done: "Done",
};

export function stageLabel(stage?: string | null): string {
  if (!stage) return "";
  return STAGE_LABELS[stage] ?? stage;
}

export function describeRun(run: RunSummary): string {
  switch (run.status) {
    case "planning":
      return "Planning";
    case "awaiting_approval":
      return "Waiting for your approval";
    case "running":
      return `Running: ${stageLabel(run.current_stage)} (${run.stage_index} of ${TOTAL_STAGES})`;
    case "completed":
      return "Completed";
    case "failed":
      return `Failed at ${stageLabel(run.failed_stage) || "unknown stage"}`;
    case "interrupted":
      return "Interrupted (server restarted)";
  }
}

export const createRun = (query: string, documentIds: string[] = []) =>
  sendJson<Run>("POST", "/api/runs", { query, document_ids: documentIds });

export const approveRun = (id: string) =>
  sendJson<{ id: string; status: string }>("POST", `/api/runs/${id}/approve`);

export const fetchRun = (id: string) => sendJson<Run>("GET", `/api/runs/${id}`);

export async function fetchRuns(days: number): Promise<RunSummary[]> {
  const data = await sendJson<{ runs: RunSummary[] }>("GET", `/api/runs?days=${days}`);
  return data.runs;
}

export type ExportRecord = {
  id: string;
  run_id: string | null;
  kind: "pdf" | "md";
  file_path: string;
  created_at: string;
};

export const deleteRun = (id: string) =>
  sendJson<{ deleted: string }>("DELETE", `/api/runs/${id}`);

export const recordExport = (runId: string, kind: "pdf" | "md", fileName: string) =>
  sendJson<{ ok: boolean }>("POST", "/api/exports", { run_id: runId, kind, file_name: fileName });

export async function fetchExports(): Promise<ExportRecord[]> {
  const data = await sendJson<{ exports: ExportRecord[] }>("GET", "/api/exports");
  return data.exports;
}

export const saveReport = (id: string, report: string) =>
  sendJson<{ saved: boolean }>("PATCH", `/api/runs/${id}/report`, { report });