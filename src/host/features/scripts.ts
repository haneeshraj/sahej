/** User scripts: evaluate a .jsx / .jsxbin file the user added in Customize, as one undo step. */
import type { RunScriptArgs } from '../../shared/api/scripts.ts';
import type { OpResult } from '../../shared/protocol.ts';
import { handle } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';

function run(args: RunScriptArgs): OpResult {
  const name = args.name || 'Script';
  const file = new File(args.path);
  if (!file.exists) {
    fail('NOT_FOUND', 'Cannot find "' + name + '" at ' + file.fsName + '. Locate it again in Customize > Scripts.');
  }
  if (args.undo) app.beginUndoGroup(name);
  try {
    $.evalFile(file);
  } catch (e) {
    const err = e as { message?: string; line?: number; __sahaj?: boolean };
    if (err && err.__sahaj) throw e;
    const where = err && err.line ? ' (line ' + err.line + ')' : '';
    fail('SCRIPT_ERROR', '"' + name + '" stopped with an error' + where + ': ' + (err && err.message ? err.message : String(e)));
  } finally {
    if (args.undo) app.endUndoGroup();
  }
  return { summary: 'Ran ' + name + '.', count: 1 };
}

function check(args: { paths: string[] }): { exists: boolean[] } {
  const out: boolean[] = [];
  const paths = args.paths || [];
  for (let i = 0; i < paths.length; i++) out.push(new File(paths[i]).exists);
  return { exists: out };
}

export function registerScripts(): void {
  handle('scripts.run', run);
  handle('scripts.check', check);
}
