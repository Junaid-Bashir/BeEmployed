import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { useSearchRunResults } from "./useSearchRunResults";

export function SearchRunTabs({
  results,
  total,
  children,
}: {
  results: ReturnType<typeof useSearchRunResults>;
  total: number;
  children: ReactNode;
}) {
  const value = results.selectedRunId ?? "all";
  const selectedRun = results.runs.find(
    (run) => run.id === results.selectedRunId,
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  useEffect(() => {
    if (editingId) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editingId]);
  return (
    <Tabs
      value={value}
      onValueChange={(id) => {
        setEditingId(null);
        results.selectRun(id);
      }}
      className="space-y-3"
    >
      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Search runs
        </p>
        <div className="max-w-full overflow-x-auto pb-1">
          <TabsList
            aria-label="Search run results"
            className="h-auto w-max justify-start gap-1"
          >
            <TabsTrigger
              value="all"
              onClick={() => {
                if (results.error || results.loading) results.selectRun("all");
              }}
            >
              All results{" "}
              <span className="ml-2 text-xs text-muted-foreground">
                {total}
              </span>
            </TabsTrigger>
            {results.runs.map((run) => (
              <TabsTrigger
                key={run.id}
                value={run.id}
                title={`${run.name ? `${run.name} · ` : ""}${new Date(run.startedAt).toLocaleString()} · ${run.status}`}
              >
                <span className="max-w-64 truncate">
                  {run.name ||
                    new Date(run.startedAt).toLocaleString(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                </span>
                {run.status === "running" && (
                  <span className="ml-2 text-xs text-muted-foreground">
                    Searching
                  </span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {selectedRun && editingId !== selectedRun.id && (
          <Button
            size="sm"
            variant="ghost"
            disabled={saving}
            onClick={() => {
              setDraft(selectedRun.name ?? "");
              setSaveError(false);
              setEditingId(selectedRun.id);
            }}
          >
            Rename search
          </Button>
        )}
        {selectedRun && editingId === selectedRun.id && (
          <form
            className="max-w-lg space-y-2"
            onSubmit={async (event) => {
              event.preventDefault();
              if (saving) return;
              setSaving(true);
              setSaveError(false);
              try {
                await results.renameRun(selectedRun.id, draft.trim() || null);
                setEditingId(null);
              } catch {
                setSaveError(true);
              } finally {
                setSaving(false);
              }
            }}
          >
            <label htmlFor={inputId} className="text-sm font-medium">
              Search name
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                ref={inputRef}
                id={inputId}
                value={draft}
                maxLength={80}
                disabled={saving}
                onChange={(event) => setDraft(event.target.value)}
                className="min-w-48 flex-1"
                placeholder="e.g. Python roles — Brussels"
              />
              <Button size="sm" type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save name"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                type="button"
                disabled={saving}
                onClick={() => setEditingId(null)}
              >
                Cancel
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Up to 80 characters. Leave blank to use the date and time.
            </p>
            {saveError && (
              <p role="alert" className="text-sm text-destructive">
                Could not save the name. Please try again.
              </p>
            )}
          </form>
        )}
      </div>
      <TabsContent value={value} className="space-y-3">
        {results.error ? (
          <div
            role="alert"
            className="flex items-center gap-3 text-sm text-muted-foreground"
          >
            Could not load this search run.
            <Button size="sm" variant="outline" onClick={results.retry}>
              Retry search runs
            </Button>
          </div>
        ) : (
          <>
            {results.selectedRunId && (
              <p className="text-xs text-muted-foreground">
                {results.loading
                  ? "Loading search results…"
                  : `${results.jobs.length} saved results from this search. Filters below apply within this run.`}
                {results.attribution === "import-time" &&
                  " Older search: grouped by import time; exact run membership was not recorded."}
              </p>
            )}
            {children}
          </>
        )}
      </TabsContent>
    </Tabs>
  );
}
