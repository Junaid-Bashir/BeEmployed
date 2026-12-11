import * as api from "@client/api";
import { createJob } from "@shared/testing/factories";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { SearchRunTabs } from "./SearchRunTabs";
import { useSearchRunResults } from "./useSearchRunResults";

vi.mock("@client/api", () => ({
  getPipelineResultRuns: vi.fn(),
  getPipelineRunJobs: vi.fn(),
  renamePipelineRun: vi.fn(),
}));
const jobs = [
  createJob({ id: "new-job", title: "New result" }),
  createJob({ id: "old-job", title: "Old result" }),
];
function Harness() {
  const results = useSearchRunResults(jobs, false);
  const location = useLocation();
  return (
    <>
      <output data-testid="run-location">
        {location.pathname + location.search}
      </output>
      <SearchRunTabs results={results} total={jobs.length}>
        <ul>
          {results.jobs.map((job) => (
            <li key={job.id}>{job.title}</li>
          ))}
        </ul>
      </SearchRunTabs>
    </>
  );
}
it("renders accessible run tabs, clears the previous job selection, and labels older attribution", async () => {
  vi.mocked(api.getPipelineResultRuns).mockResolvedValue([
    {
      id: "new",
      startedAt: "2026-12-03T10:00:00Z",
      completedAt: null,
      status: "completed",
      jobsDiscovered: 1,
      jobsProcessed: 0,
      errorMessage: null,
    },
    {
      id: "old",
      startedAt: "2026-12-02T10:00:00Z",
      completedAt: null,
      status: "completed",
      jobsDiscovered: 1,
      jobsProcessed: 0,
      errorMessage: null,
    },
  ]);
  vi.mocked(api.getPipelineRunJobs).mockImplementation(async (id) => ({
    jobIds: [`${id}-job`],
    attribution: id === "old" ? "import-time" : "recorded",
  }));
  render(
    <MemoryRouter initialEntries={["/jobs/discovered/new-job?run=new"]}>
      <Harness />
    </MemoryRouter>,
  );
  await screen.findByText("New result");
  const tabs = screen.getAllByRole("tab");
  expect(
    screen.getByRole("tablist", { name: "Search run results" }),
  ).toBeInTheDocument();
  fireEvent.mouseDown(tabs[2], { button: 0, ctrlKey: false });
  await screen.findByText("Old result");
  expect(screen.queryByText("New result")).not.toBeInTheDocument();
  expect(screen.getByTestId("run-location")).toHaveTextContent(
    "/jobs/discovered?run=old",
  );
  expect(
    screen.getByText(/Older search: grouped by import time/),
  ).toBeInTheDocument();
  fireEvent.mouseDown(screen.getByRole("tab", { name: /All results/ }), {
    button: 0,
    ctrlKey: false,
  });
  await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(2));
});

it("saves a custom tab name, reloads it and restores the date label when cleared", async () => {
  let stored = {
    id: "new",
    name: null as string | null,
    startedAt: "2026-12-03T10:00:00Z",
    completedAt: null,
    status: "completed" as const,
    jobsDiscovered: 1,
    jobsProcessed: 0,
    errorMessage: null,
  };
  vi.mocked(api.getPipelineResultRuns).mockImplementation(async () => [
    { ...stored },
  ]);
  vi.mocked(api.getPipelineRunJobs).mockResolvedValue({
    jobIds: ["new-job"],
    attribution: "recorded",
  });
  vi.mocked(api.renamePipelineRun).mockImplementation(async (_id, name) => {
    stored = { ...stored, name };
    return { ...stored };
  });
  const first = render(
    <MemoryRouter>
      <Harness />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Rename search" }));
  fireEvent.change(screen.getByLabelText("Search name"), {
    target: { value: "Python — Brussels" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save name" }));
  await screen.findByRole("tab", { name: "Python — Brussels" });
  expect(api.renamePipelineRun).toHaveBeenLastCalledWith(
    "new",
    "Python — Brussels",
  );
  first.unmount();
  render(
    <MemoryRouter>
      <Harness />
    </MemoryRouter>,
  );
  await screen.findByRole("tab", { name: "Python — Brussels" });
  fireEvent.click(screen.getByRole("button", { name: "Rename search" }));
  fireEvent.change(screen.getByLabelText("Search name"), {
    target: { value: "" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save name" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("tab", { name: "Python — Brussels" }),
    ).not.toBeInTheDocument(),
  );
  expect(api.renamePipelineRun).toHaveBeenLastCalledWith("new", null);
});
