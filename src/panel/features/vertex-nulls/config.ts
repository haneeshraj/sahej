import type { VertexNullsArgs } from '../../../shared/api/vertex-nulls.ts';
import { featureState, mergeDefaults } from '../../state/feature-state.ts';

export const VN_DEFAULTS: VertexNullsArgs = {
  // Small enough that the nulls of a busy path do not hide it.
  size: 20,
};

export const vnConfig = featureState<VertexNullsArgs>('vertexNulls', (stored) => {
  const c = mergeDefaults(VN_DEFAULTS, stored);
  if (typeof c.size !== 'number' || !(c.size >= 4 && c.size <= 400)) c.size = VN_DEFAULTS.size;
  return c;
});
