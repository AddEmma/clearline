import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import pg from "pg";
import type { Pool as PgPool, PoolClient as PgPoolClient } from "pg";

const { Pool } = pg;

export type DbDialect = "sqlite" | "postgres";

export interface DbClient {
  readonly dialect: DbDialect;
  queryOne<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<T | undefined>;
  queryAll<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<T[]>;
  execute(sql: string, params?: unknown[]): Promise<{ changes: number }>;
  execRaw(sql: string): Promise<void>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/**
 * Translates positional `?` placeholders to PostgreSQL `$1, $2, ...`
 * while ignoring `?` characters inside single-quoted SQL string literals
 * (including escaped `''` quotes).
 */
export function translatePlaceholders(sql: string): string {
  let out = "";
  let index = 0;
  let inSingleQuote = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (inSingleQuote) {
      out += ch;
      if (ch === "'") {
        if (sql[i + 1] === "'") {
          out += "'";
          i += 1;
        } else {
          inSingleQuote = false;
        }
      }
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      out += ch;
    } else if (ch === "?") {
      index += 1;
      out += `$${index}`;
    } else {
      out += ch;
    }
  }

  return out;
}

function toSqliteParams(params: unknown[]): SQLInputValue[] {
  return params.map((value) => {
    if (value === undefined) return null;
    if (Buffer.isBuffer(value)) return new Uint8Array(value);
    return value as SQLInputValue;
  });
}

export function createSqliteClient(db: DatabaseSync): DbClient {
  const txState = { active: false };

  const client: DbClient = {
    dialect: "sqlite",
    async queryOne<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<T | undefined> {
      const row = db.prepare(sql).get(...toSqliteParams(params));
      return row as T | undefined;
    },
    async queryAll<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<T[]> {
      const rows = db.prepare(sql).all(...toSqliteParams(params));
      return rows as T[];
    },
    async execute(
      sql: string,
      params: unknown[] = []
    ): Promise<{ changes: number }> {
      const res = db.prepare(sql).run(...toSqliteParams(params));
      return { changes: Number(res.changes ?? 0) };
    },
    async execRaw(sql: string): Promise<void> {
      db.exec(sql);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      if (txState.active) {
        return fn(client);
      }
      txState.active = true;
      db.exec("BEGIN IMMEDIATE;");
      try {
        const result = await fn(client);
        db.exec("COMMIT;");
        return result;
      } catch (err) {
        try {
          db.exec("ROLLBACK;");
        } catch {
          // Ignore rollback errors if SQLite already aborted the transaction
        }
        throw err;
      } finally {
        txState.active = false;
      }
    },
    async close(): Promise<void> {
      db.close();
    },
  };

  return client;
}

function shouldUsePostgresSsl(connectionString: string): boolean {
  const override = process.env.DATABASE_SSL?.trim().toLowerCase();
  if (override === "true" || override === "1") return true;
  if (override === "false" || override === "0") return false;

  const lower = connectionString.toLowerCase();
  if (lower.includes("sslmode=disable")) return false;
  return (
    lower.includes("sslmode=require") ||
    lower.includes("sslmode=verify-") ||
    lower.includes(".neon.tech") ||
    lower.includes(".supabase.co") ||
    lower.includes(".supabase.com")
  );
}

function wrapPgRunner(
  runner: PgPool | PgPoolClient,
  isTransaction: boolean,
  onClose: () => Promise<void>
): DbClient {
  const wrapper: DbClient = {
    dialect: "postgres",
    async queryOne<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<T | undefined> {
      const res = await runner.query(translatePlaceholders(sql), params);
      return res.rows[0] as T | undefined;
    },
    async queryAll<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<T[]> {
      const res = await runner.query(translatePlaceholders(sql), params);
      return res.rows as T[];
    },
    async execute(
      sql: string,
      params: unknown[] = []
    ): Promise<{ changes: number }> {
      const res = await runner.query(translatePlaceholders(sql), params);
      return { changes: Number(res.rowCount ?? 0) };
    },
    async execRaw(sql: string): Promise<void> {
      await runner.query(sql);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      if (isTransaction) {
        return fn(wrapper);
      }
      const poolClient = await (runner as PgPool).connect();
      try {
        await poolClient.query("BEGIN");
        const txClient = wrapPgRunner(poolClient, true, async () => {});
        const result = await fn(txClient);
        await poolClient.query("COMMIT");
        return result;
      } catch (err) {
        try {
          await poolClient.query("ROLLBACK");
        } catch {
          // Ignore rollback errors on dropped connections
        }
        throw err;
      } finally {
        poolClient.release();
      }
    },
    close: onClose,
  };

  return wrapper;
}

export function createPostgresClient(connectionString: string): DbClient {
  const useSsl = shouldUsePostgresSsl(connectionString);
  const pool = new Pool({
    connectionString,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  return wrapPgRunner(pool, false, async () => {
    await pool.end();
  });
}
