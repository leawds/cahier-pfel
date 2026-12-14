import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

export const dataDir = process.env.PFEL_DATA_DIR ? resolve(/* turbopackIgnore: true */ process.env.PFEL_DATA_DIR) : join(process.cwd(), ".data");
export const mediaDir = join(dataDir, "media");

export function openDatabase() {
  mkdirSync(mediaDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, "pfel.sqlite"));
  db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;");
  db.exec(readFileSync(join(process.cwd(), "db", "schema.sql"), "utf8"));
  return db;
}
