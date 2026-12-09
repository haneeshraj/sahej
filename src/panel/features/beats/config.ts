import type { BeatsArgs } from '../../../shared/api/beats.ts';
import { featureState, mergeDefaults } from '../../state/feature-state.ts';

export const BEATS_DEFAULTS: BeatsArgs = {
  sensitivity: 50,
  // About a sixth of a second at 24 fps: fast enough for drum fills, slow enough to ignore echoes.
  minGap: 4,
  target: 'layer',
};

export const beatsConfig = featureState<BeatsArgs>('beats', (stored) => {
  const c = mergeDefaults(BEATS_DEFAULTS, stored);
  if (typeof c.sensitivity !== 'number' || !(c.sensitivity >= 0 && c.sensitivity <= 100)) c.sensitivity = BEATS_DEFAULTS.sensitivity;
  if (typeof c.minGap !== 'number' || !(c.minGap >= 1 && c.minGap <= 600)) c.minGap = BEATS_DEFAULTS.minGap;
  if (c.target !== 'layer' && c.target !== 'comp') c.target = BEATS_DEFAULTS.target;
  return c;
});
