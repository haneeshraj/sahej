import type { ToolDef } from '../../app/tools.ts';
import { ConnectPage, FollowPathPage, NullPage, addNull, connectLayers, followPath, releaseFollowPath } from './RigPages.tsx';
import { connectConfig, followConfig, nullConfig } from './config.ts';

export const rigTools: ToolDef[] = [
  {
    id: 'connect',
    category: 'animate',
    section: 'Rig',
    title: 'Connect Layers',
    description: 'Draw a live line through the selected layers, in the order you picked them, that follows them as they move.',
    icon: 'connect',
    run: () => connectLayers(connectConfig.value),
    page: ConnectPage,
    keywords: 'connect connection line lines link layers rope string diagram network constellation graph cable chain spokes beam',
  },
  {
    id: 'followPath',
    category: 'animate',
    section: 'Rig',
    title: 'Follow Path',
    description: 'Send the selected layers along the path of the layer picked last (a mask or shape path).',
    icon: 'follow-path',
    run: (m) => (m.alt ? releaseFollowPath() : followPath(followConfig.value)),
    page: FollowPathPage,
    hints: ['Alt: release (bake to keyframes)'],
    keywords: 'follow path motion path along path mask shape trajectory travel orient auto orient progress',
  },
  {
    id: 'nullFromSelection',
    category: 'animate',
    section: 'Rig',
    title: 'Parent to Null',
    description: 'Add one null that the selected layers follow, keeping each exactly where it is.',
    icon: 'null-parent',
    run: (m) => addNull(m.alt ? { at: 'first' } : nullConfig.value),
    page: NullPage,
    hints: ["Alt: on the first layer's anchor point"],
    keywords: 'null from selection parent to null control parenting group rig controller handle centre center',
  },
];
