import type { ResearchSession } from "@/lib/api";

const STORAGE_KEY = "orchestra.research-sessions";
export const RESEARCH_SESSIONS_UPDATED = "orchestra:research-sessions-updated";

export type ResearchSessionsSnapshot = {
  sessions: ResearchSession[];
  error: string | null;
};

const EMPTY_SNAPSHOT: ResearchSessionsSnapshot = { sessions: [], error: null };
let cachedSnapshot: ResearchSessionsSnapshot | null = null;

function isResearchSession(value: unknown): value is ResearchSession {
  if (!value || typeof value !== "object") return false;
  const session = value as Record<string, unknown>;
  return (
    typeof session.id === "string" &&
    typeof session.query === "string" &&
    typeof session.status === "string"
  );
}

function readSessions(): ResearchSession[] {
  if (typeof window === "undefined") return [];
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (!stored) return [];

  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed) || !parsed.every(isResearchSession)) {
    throw new Error("Saved research sessions have an invalid format.");
  }
  return parsed;
}

function sortSessions(sessions: ResearchSession[]): ResearchSession[] {
  return sessions.sort((left, right) => {
    const leftTime = Date.parse(left.created_at ?? "");
    const rightTime = Date.parse(right.created_at ?? "");
    return (Number.isNaN(rightTime) ? 0 : rightTime) - (Number.isNaN(leftTime) ? 0 : leftTime);
  });
}

export function getResearchSessionsSnapshot(): ResearchSessionsSnapshot {
  if (cachedSnapshot) return cachedSnapshot;
  try {
    cachedSnapshot = { sessions: sortSessions(readSessions()), error: null };
  } catch (error) {
    console.error("Could not load research sessions", error);
    cachedSnapshot = {
      sessions: [],
      error: "Research sessions could not be loaded.",
    };
  }
  return cachedSnapshot;
}

export function getServerResearchSessionsSnapshot(): ResearchSessionsSnapshot {
  return EMPTY_SNAPSHOT;
}

export function subscribeToResearchSessions(callback: () => void): () => void {
  const handleStorage = () => {
    cachedSnapshot = null;
    callback();
  };
  window.addEventListener(RESEARCH_SESSIONS_UPDATED, callback);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(RESEARCH_SESSIONS_UPDATED, callback);
    window.removeEventListener("storage", handleStorage);
  };
}

function writeSessions(sessions: ResearchSession[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  cachedSnapshot = { sessions: sortSessions([...sessions]), error: null };
  window.dispatchEvent(new Event(RESEARCH_SESSIONS_UPDATED));
}

export function getResearchSessions(): ResearchSession[] {
  const snapshot = getResearchSessionsSnapshot();
  if (snapshot.error) throw new Error(snapshot.error);
  return snapshot.sessions;
}

export function getResearchSession(id: string): ResearchSession | undefined {
  return getResearchSessions().find((session) => session.id === id);
}

export function saveResearchSession(session: ResearchSession): void {
  const sessions = readSessions().filter((saved) => saved.id !== session.id);
  writeSessions([session, ...sessions]);
}

export function updateResearchSession(
  id: string,
  updates: Partial<ResearchSession>,
): ResearchSession {
  const sessions = readSessions();
  const index = sessions.findIndex((session) => session.id === id);
  if (index < 0) {
    throw new Error(`Research session "${id}" was not found.`);
  }

  const updated = { ...sessions[index], ...updates, updated_at: new Date().toISOString() };
  sessions[index] = updated;
  writeSessions(sessions);
  return updated;
}
