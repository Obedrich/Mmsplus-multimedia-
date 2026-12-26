import pg from 'pg';

export type Row = Record<string, unknown>;

/** Anything that can run a query: the pool itself, or one transaction. */
export interface Queryable {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  one<T = Row>(sql: string, params?: unknown[]): Promise<T | undefined>;
  /** Number of rows changed by an INSERT/UPDATE/DELETE. */
  run(sql: string, params?: unknown[]): Promise<number>;
}

export interface Db extends Queryable {
  /** Runs fn in one transaction; rolls back if it throws. */
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  /** Runs a multi-statement SQL script (migrations). */
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
  readonly kind: 'postgres' | 'pglite';
}

// Postgres type ids we parse ourselves so both drivers return the same JS values.
const INT8 = 20;
const NUMERIC = 1700;
const TIMESTAMPTZ = 1184;
const TIMESTAMP = 1114;

/** Postgres text timestamps ("2026-12-26 11:40:01.12+00") → ISO 8601 strings. */
export function pgTimestampToIso(value: string): string {
  let s = value.trim().replace(' ', 'T');
  s = s.replace(/([+-]\d{2})$/, '$1:00'); // "+00" → "+00:00"
  if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) s += 'Z'; // timestamps without a zone are stored as UTC
  return new Date(s).toISOString();
}
const toIso = pgTimestampToIso;

pg.types.setTypeParser(INT8, (v) => Number.parseInt(v, 10));
pg.types.setTypeParser(NUMERIC, (v) => Number.parseFloat(v));
pg.types.setTypeParser(TIMESTAMPTZ, toIso);
pg.types.setTypeParser(TIMESTAMP, toIso);

function wrapPgClient(client: pg.Pool | pg.PoolClient): Queryable {
  return {
    async query<T>(sql: string, params: unknown[] = []) {
      const res = await client.query(sql, params);
      return res.rows as T[];
    },
    async one<T>(sql: string, params: unknown[] = []) {
      const res = await client.query(sql, params);
      return res.rows[0] as T | undefined;
    },
    async run(sql: string, params: unknown[] = []) {
      const res = await client.query(sql, params);
      return res.rowCount ?? 0;
    },
  };
}

export function createPostgresDb(connectionString: string): Db & { pool: pg.Pool } {
  const pool = new pg.Pool({
    connectionString,
    max: Number(process.env.DB_POOL_MAX ?? 5),
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
  });
  const base = wrapPgClient(pool);
  return {
    ...base,
    kind: 'postgres',
    pool,
    async tx<T>(fn: (q: Queryable) => Promise<T>) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(wrapPgClient(client));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
    async close() {
      await pool.end();
    },
  };
}

/**
 * In-process Postgres (WebAssembly) for local development and tests.
 * dataDir undefined = in memory. Loaded lazily so production bundles never include it.
 */
export async function createPgliteDb(dataDir?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const parsers = {
    [INT8]: (v: string) => Number.parseInt(v, 10),
    [NUMERIC]: (v: string) => Number.parseFloat(v),
    [TIMESTAMPTZ]: (v: string) => toIso(v),
    [TIMESTAMP]: toIso,
  };
  const lite = await PGlite.create(dataDir, { parsers });

  type LiteLike = { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[]; affectedRows?: number }> };
  const wrap = (c: LiteLike): Queryable => ({
    async query<T>(sql: string, params: unknown[] = []) {
      return (await c.query(sql, params)).rows as T[];
    },
    async one<T>(sql: string, params: unknown[] = []) {
      return (await c.query(sql, params)).rows[0] as T | undefined;
    },
    async run(sql: string, params: unknown[] = []) {
      return (await c.query(sql, params)).affectedRows ?? 0;
    },
  });

  return {
    ...wrap(lite),
    kind: 'pglite',
    async tx<T>(fn: (q: Queryable) => Promise<T>) {
      return lite.transaction((t) => fn(wrap(t)));
    },
    async exec(sql: string) {
      await lite.exec(sql);
    },
    async close() {
      await lite.close();
    },
  };
}

/** Postgres error code for a unique-constraint violation. */
export function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
}
