import * as api from "@client/api";
import { createJob } from "@shared/testing/factories";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSearchRunResults } from "./useSearchRunResults";

vi.mock("@client/api", () => ({
  getPipelineResultRuns: vi.fn(),
  getPipelineRunJobs: vi.fn(),
  renamePipelineRun: vi.fn(),
}));
const runs = [
  {
    id: "new",
    startedAt: "2026-12-03T10:00:00Z",
    completedAt: "2026-12-03T10:10:00Z",
    status: "completed",
    jobsDiscovered: 1,
    jobsProcessed: 0,
    errorMessage: null,
  },
  {
    id: "old",
    startedAt: "2026-12-02T10:00:00Z",
    completedAt: "2026-12-02T10:10:00Z",
    status: "completed",
    jobsDiscovered: 1,
    jobsProcessed: 0,
    errorMessage: null,
  },
] as const;
const jobs = [
  createJob({ id: "new-job", title: "New role" }),
  createJob({ id: "old-job", title: "Old role" }),
  createJob({ id: "manual-job" }),
];
function wrapper(entry = "/jobs/discovered") {
  return ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[entry]}>{children}</MemoryRouter>
  );
}
describe("search run result isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getPipelineResultRuns).mockResolvedValue([...runs]);
    vi.mocked(api.getPipelineRunJobs).mockImplementation(async (id) => ({
      jobIds: [`${id}-job`],
      attribution: "recorded",
    }));
  });
  it("keeps a saved name when an older background list response arrives later", async () => {
    let resolveList: ((value: (typeof runs)[number][]) => void) | undefined;
    vi.mocked(api.getPipelineResultRuns)
      .mockResolvedValueOnce([...runs])
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveList = resolve;
          }),
      );
    vi.mocked(api.renamePipelineRun).mockResolvedValue({
      ...runs[0],
      name: "Python — Brussels",
    });
    const { result, rerender } = renderHook(
      ({ items }) => useSearchRunResults(items, false),
      { initialProps: { items: jobs }, wrapper: wrapper() },
    );
    await waitFor(() => expect(result.current.jobs).toHaveLength(1));
    rerender({ items: [...jobs] });
    await waitFor(() => expect(resolveList).toBeDefined());
    await act(async () => result.current.renameRun("new", "Python — Brussels"));
    await act(async () => resolveList?.([...runs]));
    expect(result.current.runs[0].name).toBe("Python — Brussels");
  });
  it("defaults to the latest run, switches to older results, and retains an all-results view", async () => {
    const { result } = renderHook(() => useSearchRunResults(jobs, false), {
      wrapper: wrapper(),
    });
    await waitFor(() =>
      expect(result.current.jobs.map((job) => job.id)).toEqual(["new-job"]),
    );
    act(() => result.current.selectRun("old"));
    expect(result.current.jobs).toEqual([]);
    await waitFor(() =>
      expect(result.current.jobs.map((job) => job.id)).toEqual(["old-job"]),
    );
    act(() => result.current.selectRun("all"));
    expect(result.current.jobs).toHaveLength(3);
  });
  it("restores the bookmarked run and prevents a late response from mixing results", async () => {
    let resolveOld:
      | ((value: { jobIds: string[]; attribution: "recorded" }) => void)
      | undefined;
    vi.mocked(api.getPipelineRunJobs).mockImplementation((id) =>
      id === "old"
        ? new Promise((resolve) => {
            resolveOld = resolve;
          })
        : Promise.resolve({ jobIds: ["new-job"], attribution: "recorded" }),
    );
    const { result } = renderHook(() => useSearchRunResults(jobs, false), {
      wrapper: wrapper("/jobs/discovered?run=old"),
    });
    await waitFor(() => expect(resolveOld).toBeDefined());
    act(() => result.current.selectRun("new"));
    await waitFor(() => expect(result.current.jobs[0]?.id).toBe("new-job"));
    await act(async () =>
      resolveOld?.({ jobIds: ["old-job"], attribution: "recorded" }),
    );
    expect(result.current.jobs.map((job) => job.id)).toEqual(["new-job"]);
  });
  it("shows no mixed results on failure and lets All results recover", async () => {
    vi.mocked(api.getPipelineRunJobs).mockRejectedValue(
      new Error("unavailable"),
    );
    const { result } = renderHook(() => useSearchRunResults(jobs, false), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.error).toBe(true));
    expect(result.current.jobs).toEqual([]);
    act(() => result.current.selectRun("all"));
    expect(result.current.error).toBe(false);
    expect(result.current.jobs).toHaveLength(3);
  });
  it("keeps a bookmarked older run when a background search is already running", async () => {
    const { result } = renderHook(() => useSearchRunResults(jobs, true), {
      wrapper: wrapper("/jobs/discovered?run=old"),
    });
    await waitFor(() => expect(result.current.jobs[0]?.id).toBe("old-job"));
    expect(result.current.selectedRunId).toBe("old");
  });
});
