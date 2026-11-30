// Shared response shape for the backend-backed query history feature.
import type { SqlDialect } from './sql/sqlAnalyzer';

/** One history item returned by the backend. */
export interface QueryHistoryEntry {
  id: string;
  sql: string;
  dialect: SqlDialect;
  createdAt: number;
  tableCount: number;
  joinCount: number;
  complexityLevel?: string;
  embeddingModel?: string;
}
