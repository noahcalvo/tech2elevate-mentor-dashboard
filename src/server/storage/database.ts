export interface Queryable {
  query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: Row[] }>
}

export interface Database extends Queryable {
  transaction<T>(operation: (transaction: Queryable) => Promise<T>): Promise<T>
}
