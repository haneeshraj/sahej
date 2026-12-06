/**
 * Method registry and dispatcher. Every handler is typed from the shared HostApi, and every
 * response is a JSON HostResponse string. Warnings collected during a call (see `warn`) travel
 * with a successful response so partial results are visible in the panel.
 */
import type { ArgsOf, HostApi, Method, ResultOf } from '../../shared/api/index.ts';
import { stringify } from './json.ts';
import { toHostError } from './errors.ts';

type AnyHandler = (args: any) => unknown;

const handlers: { [method: string]: AnyHandler } = {};
let warnings: string[] = [];

export function handle<M extends Method>(method: M, fn: (args: ArgsOf<M>) => ResultOf<M>): void {
  handlers[method] = fn as AnyHandler;
}

/** Record a non-fatal problem for the current call (shown to the user as a notice). */
export function warn(message: string): void {
  for (let i = 0; i < warnings.length; i++) if (warnings[i] === message) return;
  warnings.push(message);
}

export function call(method: string, args: unknown): string {
  warnings = [];
  const fn = handlers.hasOwnProperty(method) ? handlers[method] : null;
  if (!fn) {
    return stringify({ ok: false, error: { code: 'UNKNOWN_METHOD', message: 'Unknown Sahaj command: ' + method } });
  }
  try {
    const data = fn(args === undefined || args === null ? {} : args);
    const res: { ok: true; data: unknown; warnings?: string[] } = { ok: true, data: data };
    if (warnings.length) res.warnings = warnings;
    return stringify(res);
  } catch (e) {
    return stringify({ ok: false, error: toHostError(e) });
  }
}

/** Type helper for handlers kept in their own modules. */
export type Handler<M extends keyof HostApi> = (args: ArgsOf<M>) => ResultOf<M>;
