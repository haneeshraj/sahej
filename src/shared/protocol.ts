/**
 * Wire protocol between the panel (CEP/Chromium) and the host (After Effects ExtendScript).
 *
 * The panel evaluates `SahajHost.call("<method>", <args as a JSON literal>)`; the host answers
 * with a JSON string holding a {@link HostResponse}. Types only: this file emits nothing, so
 * both sides (and the ES3 host build) can import it freely.
 */

/** Machine-readable error categories. The panel maps them to wording and icons. */
export type ErrorCode =
  | 'NO_PROJECT'
  | 'NO_COMP'
  | 'NO_SELECTION'
  | 'INVALID_SELECTION'
  | 'INVALID_ARGS'
  | 'NOT_FOUND'
  | 'UNSUPPORTED'
  | 'UNKNOWN_METHOD'
  | 'SCRIPT_ERROR'
  | 'INTERNAL';

export interface HostError {
  code: ErrorCode;
  /** One sentence for the user: what is wrong and what to do about it. */
  message: string;
  /** Technical detail (ExtendScript error text and line) for logs, never shown as the main text. */
  detail?: string;
}

export type HostResponse<T> =
  | { ok: true; data: T; warnings?: string[] }
  | { ok: false; error: HostError };

/** What most operations report back: one line for a toast, plus counts for tests. */
export interface OpResult {
  summary: string;
  /** Number of things changed (keys, layers, items...). */
  count: number;
}

/** Name of the global object the host script defines in After Effects' ExtendScript engine. */
export const HOST_GLOBAL = 'SahajHost';
