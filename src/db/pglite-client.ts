import type { PGlite, Transaction } from "@electric-sql/pglite";
import type { QueryResultRow } from "pg";
import type { Database, DatabaseSession } from "./client.js";

class PGliteSession implements DatabaseSession {
  constructor(private readonly db: PGlite | Transaction) {}

  async query<TRow extends QueryResultRow = QueryResultRow>(sql: string, params: readonly unknown[] = []): Promise<{ rows: TRow[]; rowCount: number | null }> {
    const result = await this.db.query<TRow>(sql, [...params]);
    return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
  }
}

export class PGliteDatabase implements Database {
  constructor(private readonly db: PGlite) {}

  query<TRow extends QueryResultRow = QueryResultRow>(sql: string, params: readonly unknown[] = []): Promise<{ rows: TRow[]; rowCount: number | null }> {
    return new PGliteSession(this.db).query<TRow>(sql, params);
  }

  transaction<TResult>(work: (session: DatabaseSession) => Promise<TResult>): Promise<TResult> {
    return this.db.transaction(async (transaction) => work(new PGliteSession(transaction)));
  }

  async close(): Promise<void> {
    await this.db.close();
  }
}
