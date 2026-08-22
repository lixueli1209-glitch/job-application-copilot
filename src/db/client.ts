import { Pool, type PoolConfig, type PoolClient, type QueryResultRow } from "pg";

export interface DatabaseSession {
  query<TRow extends QueryResultRow = QueryResultRow>(sql: string, params?: readonly unknown[]): Promise<{ rows: TRow[]; rowCount: number | null }>;
}

export interface Database extends DatabaseSession {
  transaction<TResult>(work: (session: DatabaseSession) => Promise<TResult>): Promise<TResult>;
  close(): Promise<void>;
}

class PgSession implements DatabaseSession {
  constructor(private readonly client: Pool | PoolClient) {}

  async query<TRow extends QueryResultRow = QueryResultRow>(sql: string, params: readonly unknown[] = []): Promise<{ rows: TRow[]; rowCount: number | null }> {
    const result = await this.client.query<TRow>(sql, [...params]);
    return { rows: result.rows, rowCount: result.rowCount };
  }
}

export class PgDatabase implements Database {
  readonly #pool: Pool;

  constructor(config: PoolConfig) {
    this.#pool = new Pool(config);
  }

  query<TRow extends QueryResultRow = QueryResultRow>(sql: string, params: readonly unknown[] = []): Promise<{ rows: TRow[]; rowCount: number | null }> {
    return new PgSession(this.#pool).query<TRow>(sql, params);
  }

  async transaction<TResult>(work: (session: DatabaseSession) => Promise<TResult>): Promise<TResult> {
    const client = await this.#pool.connect();
    try {
      await client.query("BEGIN");
      const result = await work(new PgSession(client));
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.#pool.end();
  }
}
