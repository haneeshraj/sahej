/**
 * Errors the host reports to the panel. `fail` throws a tagged plain object (ExtendScript's
 * Error subclassing is unreliable); the router turns it into a HostError response. Anything
 * else thrown is an internal error and keeps the ExtendScript message and line as detail.
 */
import type { ErrorCode, HostError } from '../../shared/protocol.ts';

interface Tagged {
  __sahaj: true;
  code: ErrorCode;
  message: string;
}

export function fail(code: ErrorCode, message: string): never {
  const e: Tagged = { __sahaj: true, code: code, message: message };
  throw e;
}

export function toHostError(e: unknown): HostError {
  if (e && typeof e === 'object' && (e as Tagged).__sahaj === true) {
    const t = e as Tagged;
    return { code: t.code, message: t.message };
  }
  const err = e as { message?: string; line?: number; fileName?: string };
  const detail = (err && err.message ? err.message : String(e)) + (err && err.line ? ' (line ' + err.line + ')' : '');
  return {
    code: 'INTERNAL',
    message: 'After Effects reported an error. Nothing was changed after it occurred; use Undo if anything looks wrong.',
    detail: detail,
  };
}
