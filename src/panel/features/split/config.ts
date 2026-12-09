import type { ExplodeArgs, SplitTextArgs } from '../../../shared/api/split.ts';
import { featureState, mergeDefaults } from '../../state/feature-state.ts';

export const SPLIT_DEFAULTS: SplitTextArgs = {
  by: 'letters',
  // The middle of each letter, so letters scale and turn about themselves when animated.
  anchor: 'center',
  // Hidden rather than deleted, so the original text is still there to go back to.
  original: 'hide',
};

export const EXPLODE_DEFAULTS: ExplodeArgs = { anchor: 'center', original: 'hide' };

function fixShared<T extends ExplodeArgs>(c: T, d: T): T {
  if (c.anchor !== 'center' && c.anchor !== 'keep') c.anchor = d.anchor;
  if (c.original !== 'hide' && c.original !== 'delete') c.original = d.original;
  return c;
}

export const splitConfig = featureState<SplitTextArgs>('splitText', (stored) => {
  const c = fixShared(mergeDefaults(SPLIT_DEFAULTS, stored), SPLIT_DEFAULTS);
  if (['letters', 'words', 'lines'].indexOf(c.by) < 0) c.by = SPLIT_DEFAULTS.by;
  return c;
});

export const explodeConfig = featureState<ExplodeArgs>('explode', (stored) => fixShared(mergeDefaults(EXPLODE_DEFAULTS, stored), EXPLODE_DEFAULTS));
