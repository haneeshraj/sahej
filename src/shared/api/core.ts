/** Host methods every feature relies on: environment and selection context. */

export interface HostInfo {
  /** Sahaj host script version. */
  version: string;
  /** After Effects version string, e.g. "25.4x55". */
  appVersion: string;
  /** "win" or "mac". */
  os: 'win' | 'mac';
  projectOpen: boolean;
}

export interface CompContext {
  hasComp: boolean;
  name: string;
  frameRate: number;
  /** Seconds. */
  duration: number;
  time: number;
  workAreaStart: number;
  workAreaDuration: number;
  width: number;
  height: number;
  selectedLayers: number;
  /** Properties holding at least one selected keyframe. */
  selectedKeyProps: number;
  selectedKeys: number;
  layerMarkers: number;
  compMarkers: number;
  /** Selected 3D layers. */
  threeD: number;
}

export interface CoreApi {
  'core.info': { args: Record<string, never>; result: HostInfo };
  'core.context': { args: Record<string, never>; result: CompContext };
  /** Native After Effects dialogs, for panels too small to show their own (Sahaj Mini). */
  'core.confirm': { args: { title: string; message: string }; result: { ok: boolean } };
  'core.prompt': { args: { title: string; message: string; value: string }; result: { value: string | null } };
  /** After Effects' color picker; null when cancelled. Colors are #rrggbb. */
  'core.pickColor': { args: { color: string }; result: { color: string | null } };
}
