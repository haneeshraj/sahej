import type { ToolDef } from '../../app/tools.ts';
import { ExplodePage, SplitTextPage, explodeShapes, splitText } from './SplitPages.tsx';
import { explodeConfig, splitConfig } from './config.ts';

export const splitTools: ToolDef[] = [
  {
    id: 'splitText',
    category: 'animate',
    section: 'Text',
    title: 'Split Text',
    description: 'Break the selected text layers into a layer per letter, word or line, each staying where it was.',
    icon: 'split-text',
    run: () => splitText(splitConfig.value),
    page: SplitTextPage,
    keywords: 'split text letters characters words lines separate break apart explode type kinetic typography per character',
  },
];

export const explodeTools: ToolDef[] = [
  {
    id: 'explode',
    category: 'project',
    section: 'Organize',
    title: 'Split Shapes',
    description: 'Give each group of the selected shape layers its own layer, staying where it was.',
    icon: 'explode',
    run: () => explodeShapes(explodeConfig.value),
    page: ExplodePage,
    keywords: 'explode shape layer layers groups split separate break apart contents vector illustrator import',
  },
];
