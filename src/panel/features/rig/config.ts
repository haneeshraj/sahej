import type { ConnectArgs, FollowPathArgs, NullArgs } from '../../../shared/api/rig.ts';
import { featureState, mergeDefaults } from '../../state/feature-state.ts';

export const CONNECT_DEFAULTS: ConnectArgs = {
  mode: 'chain',
  curved: false,
  closed: false,
  width: 4,
  color: [1, 1, 1],
  trim: false,
};

export const connectConfig = featureState<ConnectArgs>('connect', (stored) => {
  const c = mergeDefaults(CONNECT_DEFAULTS, stored);
  if (c.mode !== 'chain' && c.mode !== 'hub') c.mode = CONNECT_DEFAULTS.mode;
  if (typeof c.width !== 'number' || !(c.width >= 0.1 && c.width <= 1000)) c.width = CONNECT_DEFAULTS.width;
  const good = Array.isArray(c.color) && c.color.length === 3 && c.color.every((v) => typeof v === 'number' && v >= 0 && v <= 1);
  if (!good) c.color = CONNECT_DEFAULTS.color.slice();
  return c;
});

export const FOLLOW_DEFAULTS: FollowPathArgs = { orient: true };

export const followConfig = featureState<FollowPathArgs>('followPath', (stored) => mergeDefaults(FOLLOW_DEFAULTS, stored));

export const NULL_DEFAULTS: NullArgs = { at: 'center' };

export const nullConfig = featureState<NullArgs>('nullFromSelection', (stored) => {
  const c = mergeDefaults(NULL_DEFAULTS, stored);
  if (c.at !== 'center' && c.at !== 'first') c.at = NULL_DEFAULTS.at;
  return c;
});
