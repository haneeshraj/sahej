import { TEXTIFY_DEFAULTS, normalizeTextify, type TextifyProp, type TextifyRecipe } from '../../../core/textify.ts';
import { featureState } from '../../state/feature-state.ts';
import { presetStore } from '../../state/presets.ts';

export const textifyConfig = featureState<TextifyRecipe>('textify', normalizeTextify);

const look = (patch: Partial<TextifyRecipe>): TextifyRecipe => normalizeTextify({ ...TEXTIFY_DEFAULTS, ...patch });
const props = (...list: [TextifyProp['id'], number[]][]): TextifyProp[] => list.map(([id, value]) => ({ id, value }));

/** A preset is the whole look: what moves, the exit, and the timing. */
export const textifyPresets = presetStore<TextifyRecipe>(
  'textify',
  [
    { id: 'b-pop', name: 'Pop', data: look({}) },
    { id: 'b-rise', name: 'Rise', data: look({ inProps: props(['position', [0, 60]], ['opacity', [0]]), stagger: 1.5, speed: 7, bounce: 0 }) },
    { id: 'b-blur', name: 'Blur in', data: look({ inProps: props(['blur', [40, 40]], ['tracking', [40]], ['opacity', [0]]), stagger: 1, speed: 6, bounce: 0 }) },
    { id: 'b-flip', name: 'Flip', data: look({ inProps: props(['rotationX', [-90]], ['opacity', [0]]), stagger: 2, speed: 7, bounce: 1.5 }) },
    { id: 'b-scramble', name: 'Scramble', data: look({ inProps: props(['charOffset', [20]], ['opacity', [0]]), order: 'random', stagger: 1, speed: 5, bounce: 0 }) },
    { id: 'b-typewriter', name: 'Typewriter', data: look({ inProps: props(['opacity', [0]]), outMode: 'none', stagger: 2, speed: 200, bounce: 0 }) },
    { id: 'b-drop', name: 'Drop', data: look({ inProps: props(['position', [0, -120]], ['opacity', [0]]), basedOn: 'words', stagger: 4, speed: 6, bounce: 2.5 }) },
    { id: 'b-spin', name: 'Spin', data: look({ inProps: props(['rotation', [-180]], ['scale', [0, 0]]), order: 'middle', stagger: 2, speed: 7, bounce: 1 }) },
  ],
  normalizeTextify,
);
