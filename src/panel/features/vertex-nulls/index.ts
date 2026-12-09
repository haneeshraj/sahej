import type { ToolDef } from '../../app/tools.ts';
import { VertexNullsPage, addVertexNulls, releaseVertexNulls } from './VertexNullsPage.tsx';
import { vnConfig } from './config.ts';

export const vertexNullsTools: ToolDef[] = [
  {
    id: 'vertexNulls',
    category: 'animate',
    section: 'Rig',
    title: 'Vertex Nulls',
    description: 'Put a null on every point of the selected paths or masks: move a null and its point follows.',
    icon: 'vertex-nulls',
    run: (m) => (m.alt ? releaseVertexNulls() : addVertexNulls(vnConfig.value)),
    page: VertexNullsPage,
    hints: ['Alt: release (delete the nulls, keep the shape)'],
    keywords: 'null nulls point points vertex vertices path paths mask masks shape rig pin control bezier follow puppet create nulls from paths',
  },
];
