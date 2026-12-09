import type { ToolDef } from '../../app/tools.ts';
import { CounterPage, applyCounter } from './CounterPage.tsx';
import { counterConfig } from './config.ts';

export const counterTools: ToolDef[] = [
  {
    id: 'counter',
    category: 'animate',
    section: 'Text',
    title: 'Counter',
    description: 'Make the selected text layers count from one number to another (or add one that does).',
    icon: 'counter',
    run: () => applyCounter(counterConfig.value),
    page: CounterPage,
    keywords: 'counter count number numbers counting countup count up count down odometer digits percent currency money stats ticker',
  },
];
