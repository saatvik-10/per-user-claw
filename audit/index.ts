import { Database } from "bun:sqlite";

export type AuditSource = "agent" | "gate" | "network" | "lifecycle";
export type AuditOutcome = "allowed" | "blocked" | "error";

export const db = new Database(process.env.AUDIT_DB_PATH ?? "./audit.sqlite", {
  create: true,
});

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS instances (
    id TEXT PRIMARY KEY,
    sandbox_id TEXT,
    gateway_host TEXT,
    created_at TEXT NOT NULL,
    status TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp TEXT NOT NULL,
    instance_id TEXT NOT NULL,
    source TEXT NOT NULL,
    action_type TEXT NOT NULL,
    detail TEXT NOT NULL,
    outcome TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS audit_instance_timestamp
    ON audit(instance_id, timestamp);
`);

export function audit(
  instanceId: string,
  source: AuditSource,
  actionType: string,
  detail: Record<string, unknown>,
  outcome: AuditOutcome,
) {
  db.query(
    `INSERT INTO audit(timestamp, instance_id, source, action_type, detail, outcome)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    new Date().toISOString(),
    instanceId,
    source,
    actionType,
    JSON.stringify(detail),
    outcome,
  );
}

export function getAudit(instanceId: string) {
  return db
    .query<
      {
        id: number;
        timestamp: string;
        instance_id: string;
        source: AuditSource;
        action_type: string;
        detail: string;
        outcome: AuditOutcome;
      },
      [string]
    >(
      `SELECT id, timestamp, instance_id, source, action_type, detail, outcome
       FROM audit WHERE instance_id = ? ORDER BY id`,
    )
    .all(instanceId)
    .map((row) => ({
      ...row,
      detail: JSON.parse(row.detail) as Record<string, unknown>,
    }));
}
