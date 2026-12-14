import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { openDatabase } from "@/db/connection.mjs";

const shared = globalThis as typeof globalThis & { pfelDb?: DatabaseSync };
export const db = (shared.pfelDb ??= openDatabase());

export function all<T>(sql: string, ...params: SQLInputValue[]): T[] {
  return db.prepare(sql).all(...params) as T[];
}

export function one<T>(sql: string, ...params: SQLInputValue[]): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}

export function run(sql: string, ...params: SQLInputValue[]) {
  return db.prepare(sql).run(...params);
}

export function transaction<T>(callback: () => T) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = callback();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      if (db.isTransaction) db.exec("ROLLBACK");
    } catch {
      // SQLite may have already rolled back on busy/full error.
    }
    throw error;
  }
}
