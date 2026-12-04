import { getFirebaseIdToken } from "@/lib/firebase";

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

async function getJson<T>(path: string): Promise<T> {
  const token = await getFirebaseIdToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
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
  
