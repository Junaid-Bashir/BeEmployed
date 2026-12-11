import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  spawn: vi.fn(),
  mkdir: vi.fn(),
  mkdtemp: vi.fn(),
  readFile: vi.fn(),
  rm: vi.fn(),
}));
vi.mock("node:child_process", () => ({
  spawn: mocks.spawn,
  default: { spawn: mocks.spawn },
}));
vi.mock("node:fs/promises", () => ({
  default: mocks,
  mkdir: mocks.mkdir,
  mkdtemp: mocks.mkdtemp,
  readFile: mocks.readFile,
  rm: mocks.rm,
}));

import { runJobSpy } from "../src/run";

describe("JobSpy independent searches", () => {
  const outputs = new Map<string, string>();
  let counter = 0;
  let slowIndeed = false;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    outputs.clear();
    counter = 0;
    slowIndeed = false;
    mocks.mkdir.mockResolvedValue(undefined);
    mocks.mkdtemp.mockImplementation(async (prefix) => `${prefix}${++counter}`);
    mocks.rm.mockResolvedValue(undefined);
    mocks.readFile.mockImplementation(async (path) => outputs.get(path));
    mocks.spawn.mockImplementation((_exe, _args, options) => {
      const child = Object.assign(new EventEmitter(), {
        stdout: new PassThrough(),
        stderr: new PassThrough(),
        kill: vi.fn(),
      });
      const env = options.env;
      if (!(slowIndeed && env.JOBSPY_SITES === "indeed")) {
        outputs.set(
          env.JOBSPY_OUTPUT_JSON,
          JSON.stringify([
            {
              site: env.JOBSPY_SITES,
              title: env.JOBSPY_SEARCH_TERM,
              company: "Fixture",
              location: "Leuven, BE",
              job_url: `https://example.test/${env.JOBSPY_SEARCH_TERM}`,
            },
          ]),
        );
        Promise.resolve().then(() => child.emit("close", 0));
      }
      return child;
    });
  });
  afterEach(() => vi.useRealTimers());

  it("retains completed LinkedIn results when Indeed times out", async () => {
    slowIndeed = true;
    const pending = runJobSpy({
      sites: ["linkedin", "indeed"],
      searchTerms: ["Python Developer"],
      locations: ["Leuven"],
      countryIndeed: "belgium",
    });
    await vi.waitFor(() => expect(mocks.spawn).toHaveBeenCalledTimes(2));
    await vi.advanceTimersByTimeAsync(60_001);
    const result = await pending;
    expect(result.success).toBe(true);
    expect(result.jobs).toHaveLength(1);
    expect(result.jobs[0].source).toBe("linkedin");
    expect(result.sourceErrors?.join(" ")).toContain("timed out");
    expect(mocks.rm).toHaveBeenCalledWith(expect.any(String), {
      recursive: true,
      force: true,
    });
  });
  it("isolates output files and results across simultaneous workspaces", async () => {
    const [a, b] = await Promise.all([
      runJobSpy({
        sites: ["linkedin"],
        searchTerms: ["WorkspaceA"],
        countryIndeed: "belgium",
      }),
      runJobSpy({
        sites: ["linkedin"],
        searchTerms: ["WorkspaceB"],
        countryIndeed: "belgium",
      }),
    ]);
    expect(a.jobs[0].title).toBe("WorkspaceA");
    expect(b.jobs[0].title).toBe("WorkspaceB");
    expect(mocks.spawn.mock.calls[0][2].env.JOBSPY_OUTPUT_JSON).not.toBe(
      mocks.spawn.mock.calls[1][2].env.JOBSPY_OUTPUT_JSON,
    );
  });
  it("does not start searches after cancellation", async () => {
    const result = await runJobSpy({
      sites: ["linkedin"],
      searchTerms: ["Python Developer"],
      shouldCancel: () => true,
    });
    expect(result.jobs).toEqual([]);
    expect(mocks.spawn).not.toHaveBeenCalled();
  });
});
