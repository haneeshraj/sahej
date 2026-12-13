import type { ToolDef } from '../../app/tools.ts';
import { TextifyPage, applyTextify, removeTextify } from './TextifyPage.tsx';
import { textifyConfig } from './config.ts';

export const textifyTools: ToolDef[] = [
  {
    id: 'textify',
    category: 'animate',
    section: 'Text',
    title: 'Textify',
    description: 'Animate the selected text layers in and out one letter, word or line at a time.',
    icon: 'textify',
    run: (m) => (m.alt ? removeTextify() : applyTextify(textifyConfig.value)),
    page: TextifyPage,
    hints: ['Alt: Untextify'],
    keywords:
      'textify untextify text animator animate in out reveal stagger typewriter type on per character letter word line bounce pop fade blur scramble slide flip spin x y position 3d rotation opacity mirror random preview kinetic typography title rgb split reflection shadow clip box',
  },
];
