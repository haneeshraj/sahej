import type { ToolDef } from '../../app/tools.ts';
import { LoopPage, applyLoop, removeLoop } from './LoopPage.tsx';
import { WigglePage, applyWiggle, removeWiggle } from './WigglePage.tsx';
import { BouncePage, InertiaPage, applyOvershoot, removeOvershoot } from './OvershootPage.tsx';
import { bounceConfig, inertiaConfig, loopConfig, wiggleConfig } from './config.ts';

export const motionTools: ToolDef[] = [
  {
    id: 'loop',
    category: 'animate',
    section: 'Motion',
    title: 'Loop',
    description: 'Loop the animation of the selected layers or properties: cycle, ping-pong, offset or continue.',
    icon: 'loop',
    run: (m) => (m.alt ? removeLoop() : applyLoop(loopConfig.value)),
    page: LoopPage,
    hints: ['Alt: remove the loops'],
    keywords: 'loop loopout loopin cycle repeat pingpong ping pong offset continue forever expression',
  },
  {
    id: 'wiggle',
    category: 'animate',
    section: 'Motion',
    title: 'Wiggle',
    description: 'Wiggle the selected properties, or the Position of the selected layers, with frequency and amount sliders.',
    icon: 'wiggle',
    run: (m) => (m.alt ? removeWiggle() : applyWiggle(wiggleConfig.value)),
    page: WigglePage,
    hints: ['Alt: remove the wiggles'],
    keywords: 'wiggle shake jitter random noise handheld camera shake vibrate seed loop expression',
  },
];

export const overshootTools: ToolDef[] = [
  {
    id: 'inertia',
    category: 'easing',
    section: 'Overshoot',
    title: 'Inertia',
    description: 'Where a move stops at a keyframe, let it carry on past it and swing back, like a spring.',
    icon: 'inertia',
    run: (m) => (m.alt ? removeOvershoot('inertia') : applyOvershoot(inertiaConfig.value)),
    page: InertiaPage,
    hints: ['Alt: remove the live inertia'],
    keywords: 'inertia overshoot spring elastic wobble settle swing inertial bounce damping follow through jiggle',
  },
  {
    id: 'bounce',
    category: 'easing',
    section: 'Overshoot',
    title: 'Bounce',
    description: 'Where a move stops at a keyframe, bounce it back off the keyframe like a ball, each bounce lower.',
    icon: 'bounce',
    run: (m) => (m.alt ? removeOvershoot('bounce') : applyOvershoot(bounceConfig.value)),
    page: BouncePage,
    hints: ['Alt: remove the live bounce'],
    keywords: 'bounce ball drop floor hop gravity elastic overshoot settle land',
  },
];
