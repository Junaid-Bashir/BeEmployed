/**
 * Pipeline run repository.
 */

import { randomUUID } from "node:crypto";
import type {
  PipelineRun,
  PipelineRunConfigSnapshot,
  PipelineRunInsights,
  PipelineRunJobsResponse,
  PipelineRunResultSummary,
  PipelineRunSavedDetails,
} from "@shared/types";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db, schema } from "../db/index";
import {
  getPrivateDataScope,
  privateDataScopeFilter,
} from "../tenancy/private-scope";

const { jobs, pipelineRuns } = schema;

function pipelineRunsScopeFilter() {
  return privateDataScopeFilter(pipelineRuns);
}

function jobsScopeFilter() {
  return privateDataScopeFilter(jobs);
}

function mapRowToPipelineRun(
  row: typeof schema.pipelineRuns.$inferSelect,
): PipelineRun {
  return {
    id: row.id,
    name: row.name ?? null,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    status: row.status as PipelineRun["status"],
    jobsDiscovered: row.jobsDiscovered,
    jobsProcessed: row.jobsProcessed,
    errorMessage: row.errorMessage,
    configSnapshot: parseConfigSnapshot(row.configSnapshot),
  };
}

function mapRowToSavedDetails(
  row: typeof schema.pipelineRuns.$inferSelect,
): PipelineRunSavedDetails | null {
  if (!row.requestedConfig || !row.effectiveConfig || !row.resultSummary) {
    return null;
  }

  return {
    requestedConfig:
      row.requestedConfig as PipelineRunSavedDetails["requestedConfig"],
    effectiveConfig:
      row.effectiveConfig as PipelineRunSavedDetails["effectiveConfig"],
    resultSummary:
      row.resultSummary as PipelineRunSavedDetails["resultSummary"],
  };
}

function serializeConfigSnapshot(
  value: PipelineRunConfigSnapshot | null | undefined,
): string | null {
  if (!value) return null;
  return JSON.stringify(value);
}

function parseConfigSnapshot(
  value: string | null | undefined,
): PipelineRunConfigSnapshot | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as PipelineRunConfigSnapshot;
  } catch {
    return null;
  }
}

/**
 * Create a new pipeline run.
 */
export async function createPipelineRun(args?: {
  configSnapshot?: PipelineRunConfigSnapshot | null;
  savedDetails?: PipelineRunSavedDetails | null;
}): Promise<PipelineRun> {
  const id = randomUUID();
  const now = new Date().toISOString();
  const scope = getPrivateDataScope();

  await db.insert(pipelineRuns).values({
    id,
    tenantId: scope.tenantId,
    userId: scope.userId,
    startedAt: now,
    status: "running",
    configSnapshot: serializeConfigSnapshot(args?.configSnapshot ?? null),
    requestedConfig: args?.savedDetails?.requestedConfig ?? null,
    effectiveConfig: args?.savedDetails?.effectiveConfig ?? null,
    resultSummary: args?.savedDetails?.resultSummary ?? null,
  });

  return {
    id,
    name: null,
    startedAt: now,
    completedAt: null,
    status: "running",
    jobsDiscovered: 0,
    jobsProcessed: 0,
    errorMessage: null,
    configSnapshot: args?.configSnapshot ?? null,
  };
}

/**
 * Update a pipeline run.
 */
export async function updatePipelineRun(
  id: string,
  update: Partial<{
    completedAt: string;
    status: "running" | "completed" | "failed" | "cancelled";
    jobsDiscovered: number;
    jobsProcessed: number;
    errorMessage: string;
    configSnapshot: PipelineRunConfigSnapshot | null;
    resultSummary: PipelineRunResultSummary | null;
  }>,
): Promise<void> {
  const { configSnapshot, resultSummary, ...rest } = update;
  await db
    .update(pipelineRuns)
    .set({
      ...rest,
      ...(Object.hasOwn(update, "configSnapshot")
        ? {
            configSnapshot: serializeConfigSnapshot(configSnapshot ?? null),
          }
        : {}),
      ...(Object.hasOwn(update, "resultSummary")
        ? { resultSummary: resultSummary ?? null }
        : {}),
    })
    .where(and(pipelineRunsScopeFilter(), eq(pipelineRuns.id, id)));
}

/**
 * Get the latest pipeline run.
 */
export async function getLatestPipelineRun(): Promise<PipelineRun | null> {
  const [row] = await db
    .select()
    .from(pipelineRuns)
    .where(pipelineRunsScopeFilter())
    .orderBy(desc(pipelineRuns.startedAt))
    .limit(1);

  if (!row) return null;

  return mapRowToPipelineRun(row);
}

/**
 * Get recent pipeline runs.
 */
export async function getRecentPipelineRuns(
  limit: number | null = 10,
): Promise<PipelineRun[]> {
  const query = db
    .select()
    .from(pipelineRuns)
    .where(pipelineRunsScopeFilter())
    .orderBy(desc(pipelineRuns.startedAt));
  const rows = limit === null ? await query : await query.limit(limit);

  return rows.map(mapRowToPipelineRun);
}

export async function getPipelineRunJobs(
  id: string,
): Promise<PipelineRunJobsResponse | null> {
  const [run] = await db
    .select()
    .from(pipelineRuns)
    .where(and(pipelineRunsScopeFilter(), eq(pipelineRuns.id, id)))
    .limit(1);
  if (!run) return null;
  const summary = run.resultSummary as PipelineRunResultSummary | null;
  const recorded = Array.isArray(summary?.resultJobIds);
  if (recorded) {
    const ids = [
      ...new Set(
        summary.resultJobIds?.filter((value) => typeof value === "string") ??
          [],
      ),
    ];
    const jobIds: string[] = [];
    for (let offset = 0; offset < ids.length; offset += 200) {
      const rows = await db
        .select({ id: jobs.id })
        .from(jobs)
        .where(
          and(
            jobsScopeFilter(),
            inArray(jobs.id, ids.slice(offset, offset + 200)),
          ),
        );
      jobIds.push(...rows.map((row) => row.id));
    }
    return { jobIds, attribution: "recorded" };
  }
  // Legacy runs did not record membership. Do not infer open-ended date ranges.
  if (!run.completedAt) return { jobIds: [], attribution: "import-time" };
  const rows = await db
    .select({ id: jobs.id })
    .from(jobs)
    .where(
      and(
        jobsScopeFilter(),
        gte(jobs.createdAt, run.startedAt),
        lte(jobs.createdAt, run.completedAt),
      ),
    );
  return { jobIds: rows.map((row) => row.id), attribution: "import-time" };
}

export async function getPipelineRunById(
  id: string,
): Promise<PipelineRun | null> {
  const [row] = await db
    .select()
    .from(pipelineRuns)
    .where(and(pipelineRunsScopeFilter(), eq(pipelineRuns.id, id)))
    .limit(1);

  return row ? mapRowToPipelineRun(row) : null;
}

export async function renamePipelineRun(
  id: string,
  name: string | null,
): Promise<PipelineRun | null> {
  const [row] = await db
    .update(pipelineRuns)
    .set({ name })
    .where(and(pipelineRunsScopeFilter(), eq(pipelineRuns.id, id)))
    .returning();
  return row ? mapRowToPipelineRun(row) : null;
}

export async function getPipelineRunInsights(
  id: string,
): Promise<PipelineRunInsights | null> {
  const [row] = await db
    .select()
    .from(pipelineRuns)
    .where(and(pipelineRunsScopeFilter(), eq(pipelineRuns.id, id)))
    .limit(1);
  if (!row) return null;

  const run = mapRowToPipelineRun(row);
  const savedDetails = mapRowToSavedDetails(row);

  const durationMs =
    run.completedAt == null
      ? null
      : Math.max(
          0,
          new Date(run.completedAt).getTime() -
            new Date(run.startedAt).getTime(),
        );

  if (!run.completedAt) {
    return {
      run,
      exactMetrics: { durationMs },
      savedDetails,
      inferredMetrics: {
        jobsCreated: { value: null, quality: "unavailable" },
        jobsUpdated: { value: null, quality: "unavailable" },
        jobsProcessed: { value: null, quality: "unavailable" },
      },
    };
  }

  const countSelection = { count: sql<number>`count(*)` };
  const [[createdRow], [updatedRow], [processedRow]] = await Promise.all([
    db
      .select(countSelection)
      .from(jobs)
      .where(
        and(
          gte(jobs.createdAt, run.startedAt),
          lte(jobs.createdAt, run.completedAt),
          jobsScopeFilter(),
        ),
      ),
    db
      .select(countSelection)
      .from(jobs)
      .where(
        and(
          gte(jobs.updatedAt, run.startedAt),
          lte(jobs.updatedAt, run.completedAt),
          jobsScopeFilter(),
        ),
      ),
    db
      .select(countSelection)
      .from(jobs)
      .where(
        and(
          gte(jobs.processedAt, run.startedAt),
          lte(jobs.processedAt, run.completedAt),
          jobsScopeFilter(),
        ),
      ),
  ]);

  return {
    run,
    exactMetrics: { durationMs },
    savedDetails,
    inferredMetrics: {
      jobsCreated: {
        value: createdRow?.count ?? 0,
        quality: "inferred_from_timestamps",
      },
      jobsUpdated: {
        value: updatedRow?.count ?? 0,
        quality: "inferred_from_timestamps",
      },
      jobsProcessed: {
        value: processedRow?.count ?? 0,
        quality: "inferred_from_timestamps",
      },
    },
  };
}
