import type { ToolDef } from '../../app/tools.ts';
import { MarkerMotionPage, applyMarkerMotion } from './MarkerMotionPage.tsx';
import { mmConfig } from './config.ts';

const other = (s: 'layer' | 'comp') => (s === 'layer' ? 'comp' : 'layer');

export const markerMotionTools: ToolDef[] = [
  {
    id: 'markerMotion',
    category: 'animate',
    section: 'Repeat',
    title: 'Marker Motion',
    description: 'Repeat or grow the selected keyframes at layer or composition markers.',
    icon: 'marker-motion',
    page: MarkerMotionPage,
    keywords: 'copier grow markers beat sync repeat keyframes sync assistant',
  },
  {
    id: 'markerMotion.copier',
    category: 'animate',
    section: 'Repeat',
    title: 'Copier',
    description: 'Copy the selected keyframes to every marker, using the Marker Motion settings.',
    icon: 'copier',
    hints: ['Alt: use the other marker source (layer / composition)', 'Shift: live expression instead of keyframes'],
    run: (m) => {
      const c = mmConfig.value;
      return applyMarkerMotion({ ...c, operation: 'copier', source: m.alt ? other(c.source) : c.source, output: m.shift ? 'live' : c.output });
    },
    keywords: 'repeat markers copy keyframes',
  },
  {
    id: 'markerMotion.grow',
    category: 'animate',
    section: 'Repeat',
    title: 'Grow',
    description: 'Repeat the selected keyframes at every marker, each one starting where the last ended.',
    icon: 'grow',
    hints: ['Alt: use the other marker source (layer / composition)', 'Shift: live expression instead of keyframes'],
    run: (m) => {
      const c = mmConfig.value;
      return applyMarkerMotion({ ...c, operation: 'grow', source: m.alt ? other(c.source) : c.source, output: m.shift ? 'live' : c.output });
    },
    keywords: 'accumulate progressive markers increment',
  },
];
