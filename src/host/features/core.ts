/** Environment and selection context, polled by the panel to keep its pages informed. */
import type { CompContext, HostInfo } from '../../shared/api/core.ts';
import { handle } from '../runtime/router.ts';
import { activeCompOrNull } from '../ae/comp.ts';
import { layerMarkers, selectedKeyframes } from '../ae/selection.ts';

function info(): HostInfo {
  return {
    version: __SAHAJ_VERSION__,
    appVersion: app.version,
    os: $.os.indexOf('Windows') >= 0 ? 'win' : 'mac',
    projectOpen: !!app.project,
  };
}

function context(): CompContext {
  const comp = activeCompOrNull();
  if (!comp) {
    return {
      hasComp: false, name: '', frameRate: 0, duration: 0, time: 0, workAreaStart: 0, workAreaDuration: 0,
      width: 0, height: 0, selectedLayers: 0, selectedKeyProps: 0, selectedKeys: 0, layerMarkers: 0, compMarkers: 0, threeD: 0,
    };
  }
  const keySel = selectedKeyframes(comp);
  let keys = 0;
  for (let i = 0; i < keySel.length; i++) keys += keySel[i].keys.length;
  let lm = 0;
  let threeD = 0;
  const layers = comp.selectedLayers;
  for (let i = 0; i < layers.length; i++) {
    const m = layerMarkers(layers[i]);
    if (m) lm += m.numKeys;
    if ((layers[i] as AVLayer).threeDLayer) threeD++;
  }
  return {
    hasComp: true,
    name: comp.name,
    frameRate: comp.frameRate,
    duration: comp.duration,
    time: comp.time,
    workAreaStart: comp.workAreaStart,
    workAreaDuration: comp.workAreaDuration,
    width: comp.width,
    height: comp.height,
    selectedLayers: layers.length,
    selectedKeyProps: keySel.length,
    selectedKeys: keys,
    layerMarkers: lm,
    compMarkers: comp.markerProperty ? comp.markerProperty.numKeys : 0,
    threeD: threeD,
  };
}

export function registerCore(): void {
  handle('core.info', info);
  handle('core.context', context);
  handle('core.confirm', (a) => ({ ok: confirm(a.message, false, a.title) }));
  handle('core.prompt', (a) => {
    const v = prompt(a.message, a.value || '', a.title);
    return { value: v === null || v === undefined ? null : String(v) };
  });
  handle('core.pickColor', (a) => {
    const start = /^#[0-9a-fA-F]{6}$/.test(a.color || '') ? parseInt(a.color.substring(1), 16) : 0xffffff;
    const n = $.colorPicker(start);
    if (n < 0) return { color: null };
    let hex = n.toString(16);
    while (hex.length < 6) hex = '0' + hex;
    return { color: '#' + hex };
  });
}
