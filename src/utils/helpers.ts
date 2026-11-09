/**
 * Parse a JSON string field from SQLite (labels, etc.)
 */
export function parseJsonField<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

/**
 * Safely stringify a value to JSON for SQLite storage
 */
export function stringifyJsonField(value: unknown): string {
  return JSON.stringify(value ?? []);
}

/**
 * Create an ISO timestamp string
 */
export function nowISO(): string {
  return new Date().toISOString();
}
