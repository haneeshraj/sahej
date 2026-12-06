import type { MarkerMotionArgs } from '../../../shared/api/marker-motion.ts';
import { featureState, mergeDefaults } from '../../state/feature-state.ts';

export const MM_DEFAULTS: MarkerMotionArgs = {
  operation: 'copier',
  source: 'layer',
  output: 'keys',
  growMethod: 'step',
  offsetFrames: 0,
  truncate: true,
  clearRange: true,
  // The reference tool's defaults: Bounce Amount 5, Frequency 75, Resistance 100.
  bounce: { enabled: false, amount: 5, frequency: 75, resistance: 100 },
};

export const mmConfig = featureState<MarkerMotionArgs>('markerMotion', (stored) => {
  const c = mergeDefaults(MM_DEFAULTS, stored);
  if (c.operation !== 'grow') c.operation = 'copier';
  if (c.source !== 'comp') c.source = 'layer';
  if (c.output !== 'live') c.output = 'keys';
  if (c.growMethod !== 'integrate') c.growMethod = 'step';
  return c;
});
