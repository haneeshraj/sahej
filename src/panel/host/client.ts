/**
 * Typed calls into the After Effects host. `call('markerMotion.apply', args)` is checked against
 * the shared HostApi, so the panel cannot send the wrong arguments or misread a result.
 */
import type { ArgsOf, Method, ResultOf } from '../../shared/api/index.ts';
import type { ErrorCode, HostResponse } from '../../shared/protocol.ts';
import { HOST_GLOBAL } from '../../shared/protocol.ts';
import { evalScript, inCep, systemPath } from './cep.ts';
import { mockCall } from './mock.ts';

export class HostCallError extends Error {
  readonly code: ErrorCode;
  readonly detail?: string;
  constructor(code: ErrorCode, message: string, detail?: string) {
    super(message);
    this.code = code;
    this.detail = detail;
  }
}

export interface CallResult<T> {
  data: T;
  warnings: string[];
}

/** JSON as an ASCII-only ExtendScript literal (non-ASCII, U+2028/9 included, become \u escapes). */
function literal(v: unknown): string {
  return JSON.stringify(v ?? {}).replace(/[^\x00-\x7e]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

let hostChecked = false;

/** Make sure the host script is loaded in After Effects' engine (reload it if the engine was reset). */
async function ensureHost(): Promise<void> {
  if (hostChecked) return;
  const t = await evalScript(`typeof ${HOST_GLOBAL}`);
  if (t !== 'object') {
    const file = systemPath('extension') + '/host/sahaj.jsx';
    await evalScript(`$.evalFile(${literal(file)})`);
    const again = await evalScript(`typeof ${HOST_GLOBAL}`);
    if (again !== 'object') throw new HostCallError('INTERNAL', "Sahaj's After Effects script could not be loaded. Close and reopen the panel.");
  }
  hostChecked = true;
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Call a host method. Calls are serialized: After Effects runs one script at a time, and a
 * queue keeps a slow operation from interleaving with the panel's context polling.
 */
export function call<M extends Method>(method: M, args: ArgsOf<M>, timeoutMs = 600000): Promise<CallResult<ResultOf<M>>> {
  const run = async (): Promise<CallResult<ResultOf<M>>> => {
    let raw: string;
    if (!inCep) {
      raw = await mockCall(method, args);
    } else {
      await ensureHost();
      raw = await evalScript(`${HOST_GLOBAL}.call(${literal(method)},${literal(args)})`, timeoutMs);
    }
    if (raw === 'EvalScript error.' || !raw) {
      hostChecked = false;
      throw new HostCallError('INTERNAL', 'After Effects could not run the command. Try again; if it keeps failing, reopen the panel.');
    }
    let res: HostResponse<ResultOf<M>>;
    try {
      res = JSON.parse(raw) as HostResponse<ResultOf<M>>;
    } catch {
      throw new HostCallError('INTERNAL', 'After Effects sent an unreadable answer.', raw.slice(0, 300));
    }
    if (!res.ok) throw new HostCallError(res.error.code, res.error.message, res.error.detail);
    return { data: res.data, warnings: res.warnings || [] };
  };
  const p = queue.then(run, run);
  queue = p.catch(() => undefined);
  return p;
}
