/** User scripts (Customize > Scripts): run a .jsx or .jsxbin the user added to Sahaj. */
import type { OpResult } from '../protocol.ts';

export interface RunScriptArgs {
  /** Absolute path of the script file. */
  path: string;
  /** Display name, also the name of the undo step. */
  name: string;
  /** Wrap the run in one undo step (off for scripts that manage their own undo). */
  undo: boolean;
}

export interface ScriptsApi {
  'scripts.run': { args: RunScriptArgs; result: OpResult };
  /** Which of these files exist (Customize marks missing scripts). */
  'scripts.check': { args: { paths: string[] }; result: { exists: boolean[] } };
}
