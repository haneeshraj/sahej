import type { ToolDef } from '../../app/tools.ts';
import { BeatsPage, clearBeats, findBeats } from './BeatsPage.tsx';
import { beatsConfig } from './config.ts';

export const beatsTools: ToolDef[] = [
  {
    id: 'beats',
    category: 'animate',
    section: 'Timing',
    title: 'Beat Markers',
    description: 'Put a marker on every beat of the selected music, over the work area.',
    icon: 'beats',
    run: (m) => (m.alt ? clearBeats(beatsConfig.value.target) : findBeats(beatsConfig.value)),
    page: BeatsPage,
    hints: ['Alt: clear the beat markers'],
    keywords: 'beat beats music audio rhythm markers sync bpm tempo kick drum song detect onset amplitude',
  },
];
