/**
 * The complete host API: method name -> { args, result }. Each feature declares its own slice
 * in ./<feature>.ts; this file joins them. The panel's client and the host's router are both
 * typed from it, so a method cannot be called with the wrong arguments or registered with the
 * wrong handler.
 */
import type { CoreApi } from './core.ts';
import type { MarkerMotionApi } from './marker-motion.ts';
import type { ScriptsApi } from './scripts.ts';
import type { StaggerApi } from './stagger.ts';
import type { EasingApi } from './easing.ts';
import type { LayoutApi } from './layout.ts';
import type { ColorApi } from './color.ts';
import type { ProjectApi } from './project.ts';
import type { VertexNullsApi } from './vertex-nulls.ts';
import type { MotionApi } from './motion.ts';
import type { BeatsApi } from './beats.ts';
import type { SplitApi } from './split.ts';
import type { CounterApi } from './counter.ts';
import type { RigApi } from './rig.ts';
import type { TextifyApi } from './textify.ts';

export type HostApi = CoreApi & MarkerMotionApi & ScriptsApi & StaggerApi & EasingApi & LayoutApi & ColorApi & ProjectApi & VertexNullsApi & MotionApi & BeatsApi & SplitApi & CounterApi & RigApi & TextifyApi;

export type Method = keyof HostApi;
export type ArgsOf<M extends Method> = HostApi[M]['args'];
export type ResultOf<M extends Method> = HostApi[M]['result'];
