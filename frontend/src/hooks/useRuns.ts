"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ApiError,
  fetchRun,
  fetchRuns,
  isActiveStatus,
  type Run,
  type RunSummary,
} from "@/lib/api";

const FAST_POLL_MS = 1500;
const LIST_POLL_MS = 3000;
const RETRY_POLL_MS = 5000;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Could not reach the server.";
}

/** Follows one run. The run lives on the server, so leaving this page and coming back
 * (or refreshing) simply picks the run up again from where it is. */
export function useRun(runId: string | null) {
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((value) => value + 1), []);

  useEffect(() => {
    if (!runId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const load = async () => {
      try {
        const data = await fetchRun(runId);
        if (cancelled) return;
        setRun(data);
        setError(null);
        if (isActiveStatus(data.status)) timer = setTimeout(load, FAST_POLL_MS);
      } catch (caught) {
        if (cancelled) return;
        setError(messageOf(caught));
        const permanent = caught instanceof ApiError && [401, 403, 404].includes(caught.status);
        if (!permanent) timer = setTimeout(load, RETRY_POLL_MS); // server may be restarting
      }
    };

    void load();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [runId, tick]);

  const current = run && run.id === runId ? run : null;
  return {
    run: current,
    error,
    loading: runId !== null && current === null && error === null,
    refresh,
  };
}

/** The user's recent runs (for the Overview). Keeps refreshing while any run is active. */
export function useRuns(limit = 5) {
  const [runs, setRuns] = useState<RunSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const load = async () => {
      try {
        const data = await fetchRuns();
        if (cancelled) return;
        setRuns(data.slice(0, limit));
        setError(null);
        if (data.some((item) => isActiveStatus(item.status))) {
          timer = setTimeout(load, LIST_POLL_MS);
        }
      } catch (caught) {
        if (cancelled) return;
        setError(messageOf(caught));
        timer = setTimeout(load, RETRY_POLL_MS);
      }
    };

    void load();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [limit]);

  return { runs: runs ?? [], loading: runs === null && error === null, error };
}
