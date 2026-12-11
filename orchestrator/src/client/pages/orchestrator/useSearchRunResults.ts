import * as api from "@client/api";
import type {
  JobListItem,
  JobStatus,
  PipelineRun,
  PipelineRunJobsResponse,
} from "@shared/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

export function useSearchRunResults(
  jobs: JobListItem[],
  isPipelineRunning: boolean,
) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [runs, setRuns] = useState<PipelineRun[]>([]);
  const [runsLoading, setRunsLoading] = useState(true);
  const [listError, setListError] = useState(false);
  const listRequest = useRef(0);
  const [refresh, setRefresh] = useState(0);
  const [results, setResults] = useState<
    (PipelineRunJobsResponse & { runId: string; error?: boolean }) | null
  >(null);
  const requested = params.get("run");
  const selectedRunId =
    requested === "all" ? null : requested || runs[0]?.id || null;
  const selectRun = useCallback(
    (id: string) => {
      const next = new URLSearchParams(params);
      if (id === "latest") next.delete("run");
      else next.set("run", id);
      const tab = pathname.split("/")[2] || "discovered";
      navigate(`/jobs/${tab}?${next.toString()}`);
    },
    [navigate, params, pathname],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: Job refreshes and explicit retries must reload the saved run list.
  useEffect(() => {
    let active = true;
    const load = async () => {
      const request = ++listRequest.current;
      try {
        const next = await api.getPipelineResultRuns();
        if (!active || request !== listRequest.current) return;
        setRuns((previous) =>
          JSON.stringify(previous) === JSON.stringify(next) ? previous : next,
        );
        setListError(false);
      } catch {
        if (active && request === listRequest.current) setListError(true);
      } finally {
        if (active && request === listRequest.current) setRunsLoading(false);
      }
    };
    void load();
    const timer = isPipelineRunning
      ? setInterval(() => void load(), 10_000)
      : undefined;
    return () => {
      active = false;
      if (timer) clearInterval(timer);
    };
  }, [isPipelineRunning, jobs, refresh]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Imports and run progress can change membership without changing the selected run ID.
  useEffect(() => {
    if (!selectedRunId) return;
    let active = true;
    void api
      .getPipelineRunJobs(selectedRunId)
      .then((next) => {
        if (active) setResults({ ...next, runId: selectedRunId });
      })
      .catch(() => {
        if (active)
          setResults({
            runId: selectedRunId,
            jobIds: [],
            attribution: "recorded",
            error: true,
          });
      });
    return () => {
      active = false;
    };
  }, [selectedRunId, runs, jobs, refresh]);

  const loading =
    requested !== "all" &&
    (runsLoading || Boolean(selectedRunId && results?.runId !== selectedRunId));
  const scopedJobs = useMemo(() => {
    if (loading) return [];
    if (!selectedRunId) return jobs;
    if (results?.runId !== selectedRunId || results.error) return [];
    const ids = new Set(results.jobIds);
    return jobs.filter((job) => ids.has(job.id));
  }, [jobs, loading, results, selectedRunId]);
  const stats = useMemo(() => {
    const counts: Record<JobStatus, number> = {
      discovered: 0,
      processing: 0,
      ready: 0,
      applied: 0,
      in_progress: 0,
      skipped: 0,
      expired: 0,
    };
    for (const job of scopedJobs) counts[job.status]++;
    return counts;
  }, [scopedJobs]);
  const error =
    (listError && requested !== "all") ||
    Boolean(selectedRunId && results?.runId === selectedRunId && results.error);
  const renameRun = async (id: string, name: string | null) => {
    const updated = await api.renamePipelineRun(id, name);
    // An older poll response must not overwrite the newly saved label.
    listRequest.current++;
    setRuns((previous) =>
      previous.map((run) => (run.id === id ? updated : run)),
    );
  };
  return {
    runs,
    selectedRunId,
    selectRun,
    renameRun,
    jobs: scopedJobs,
    stats,
    loading,
    error,
    attribution:
      selectedRunId && results?.runId === selectedRunId
        ? results.attribution
        : null,
    retry: () => setRefresh((value) => value + 1),
    containsJob: (id: string | null) =>
      !loading &&
      (!selectedRunId ||
        Boolean(
          id && results?.runId === selectedRunId && results.jobIds.includes(id),
        )),
  };
}
