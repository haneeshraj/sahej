/**
 * Sahaj host script for After Effects (ExtendScript, ES3).
 *
 * Built by tools/build.mjs into one file: esbuild bundles these modules, TypeScript lowers the
 * result to ES3, and the build refuses output that is not valid ES3. The only global it defines
 * is `SahajHost` (After Effects runs every extension's scripts in one shared engine).
 */
import { call } from './runtime/router.ts';
import { registerCore } from './features/core.ts';
import { registerMarkerMotion } from './features/marker-motion.ts';
import { registerScripts } from './features/scripts.ts';
import { registerStagger } from './features/stagger.ts';
import { registerEasing } from './features/easing.ts';
import { registerKeyClean } from './features/key-clean.ts';
import { registerLayout } from './features/layout.ts';
import { registerGrids } from './features/grids.ts';
import { registerColor } from './features/color.ts';
import { registerProject } from './features/project.ts';
import { registerComps } from './features/comps.ts';
import { registerTimeline } from './features/timeline.ts';
import { registerFocus } from './features/focus.ts';
import { registerVertexNulls } from './features/vertex-nulls.ts';
import { registerMotion } from './features/motion.ts';
import { registerBeats } from './features/beats.ts';
import { registerSplit } from './features/split.ts';
import { registerCounter } from './features/counter.ts';
import { registerTextify } from './features/textify.ts';
import { registerRig } from './features/rig.ts';

registerCore();
registerMarkerMotion();
registerScripts();
registerStagger();
registerEasing();
registerKeyClean();
registerLayout();
registerGrids();
registerColor();
registerProject();
registerComps();
registerTimeline();
registerFocus();
registerVertexNulls();
registerMotion();
registerBeats();
registerSplit();
registerCounter();
registerTextify();
registerRig();

$.global.SahajHost = {
  version: __SAHAJ_VERSION__,
  call: call,
};
