import { getFirebaseIdToken } from "@/lib/firebase";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000"
).replace(/\/$/, "");

export type ResearchTraceStep = {
  status: "success" | "warning" | "pending";
  title: string;
  role: string;
  tag: string;
  description: string;
  tagType?: "success" | "warning" | "neutral";
  duration_s?: number;
};

export type RunStatus =
  | "planning"
  | "awaiting_approval"
  | "running"
  | "completed"
  | "failed"
  | "interrupted";

export type RunSummary = {
  id: string;
  query: string;
  status: RunStatus;
  stage: string | null;
  stage_label: string | null;
  stage_index: number;
  stage_total: number;
  error: string | null;
  error_stage: string | null;
  error_stage_label: string | null;
  created_at: string;
  updated_at: string;
};

export type Run = RunSummary & {
  plan: string[];
  steps: ResearchTraceStep[];
  report: string;
};

export type KnowledgeDocument = {
  id: string;
  filename: string;
  collection: string;
  chunks: number;
  created_at?: string;
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getFirebaseIdToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    cache: "no-store",
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (typeof body?.detail === "string") detail = body.detail;
      else if (Array.isArray(body?.detail)) detail = "Please check your question and try again.";
    } catch {
      // keep the generic message
    }
    throw new ApiError(detail, response.status);
  }
  return (await response.json()) as T;
}

export function isActiveStatus(status: RunStatus): boolean {
  return status === "planning" || status === "running";
}

export function createRun(query: string): Promise<Run> {
  return request<Run>("/api/runs", { method: "POST", body: JSON.stringify({ query }) });
}

export function fetchRun(id: string): Promise<Run> {
  return request<Run>(`/api/runs/${encodeURIComponent(id)}`);
}

export async function fetchRuns(): Promise<RunSummary[]> {
  const data = await request<{ runs?: RunSummary[] }>("/api/runs");
  return data.runs ?? [];
}

export function approveRun(id: string): Promise<Run> {
  return request<Run>(`/api/runs/${encodeURIComponent(id)}/approve`, { method: "POST" });
}

export function retryRun(id: string): Promise<Run> {
  return request<Run>(`/api/runs/${encodeURIComponent(id)}/retry`, { method: "POST" });
}

/** One line that says where a run is, or where it broke. Used on the Overview cards. */
export function describeRunProgress(run: RunSummary): string {
  const stage = `${run.stage_label ?? "Starting"} (${run.stage_index} of ${run.stage_total})`;
  switch (run.status) {
    case "planning":
      return `Planning: ${stage}`;
    case "running":
      return `Running: ${stage}`;
    case "awaiting_approval":
      return "Plan ready, waiting for your approval";
    case "completed":
      return "Completed";
    case "failed":
      return `Failed at ${run.error_stage_label ?? "an unknown stage"}${run.error ? `: ${run.error}` : ""}`;
    case "interrupted":
      return `Interrupted at ${run.error_stage_label ?? "an unknown stage"}: server restarted. Open the run to retry.`;
  }
}

async function getJson<T>(path: string): Promise<T> {
  return request<T>(path);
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
  
