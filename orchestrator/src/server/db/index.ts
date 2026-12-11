/**
 * Database connection and initialization.
 */

import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { getDataDir } from "../config/dataDir";
import * as schema from "./schema";

// Database path - can be overridden via env for Docker
const DB_PATH = join(getDataDir(), "jobs.db");

// Ensure data directory exists
const dataDir = dirname(DB_PATH);
if (!existsSync(dataDir)) {
  mkdirSync(dataDir, { recursive: true });
}

const sqlite = new Database(DB_PATH);
sqlite.pragma("journal_mode = WAL");
// Additive compatibility update for existing local installations. Full database
// migrations create this column too; no existing run or job data is rewritten.
if (
  sqlite
    .prepare(
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name='pipeline_runs'",
    )
    .get()
) {
  const columns = sqlite.pragma("table_info(pipeline_runs)") as Array<{
    name: string;
  }>;
  if (!columns.some((column) => column.name === "name"))
    sqlite.exec("ALTER TABLE pipeline_runs ADD COLUMN name TEXT");
}
let isClosed = false;

export const db = drizzle(sqlite, { schema });

export { schema };

export function closeDb() {
  if (isClosed) return;
  sqlite.close();
  isClosed = true;
}
