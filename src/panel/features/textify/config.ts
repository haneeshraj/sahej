import { TEXTIFY_DEFAULTS, normalizeTextify, type TextifyProp, type TextifyPropId, type TextifyRecipe } from '../../../core/textify.ts';
import { featureState } from '../../state/feature-state.ts';
import { presetStore } from '../../state/presets.ts';

export const textifyConfig = featureState<TextifyRecipe>('textify', normalizeTextify);

const fx = (...list: [TextifyPropId, number[]][]): TextifyProp[] => list.map(([id, value]) => ({ id, value }));
/** A look whose pieces leave the way they came in, unless the patch says otherwise. */
const look = (ins: TextifyProp[], patch: Partial<TextifyRecipe> = {}): TextifyRecipe =>
  normalizeTextify({ ...TEXTIFY_DEFAULTS, inProps: ins, outProps: ins, ...patch });

/** A preset is the whole look: the In and Out effects and the timing. */
export const textifyPresets = presetStore<TextifyRecipe>(
  'textify',
  [
    { id: 'b-pop', name: 'Pop', data: look(fx(['scale', [0]], ['opacity', [0]])) },
    { id: 'b-rise', name: 'Rise', data: look(fx(['positionY', [60]], ['opacity', [0]]), { stagger: 1.5, speed: 7, bounce: 0 }) },
    { id: 'b-slide', name: 'Slide', data: look(fx(['positionX', [120]], ['opacity', [0]]), { basedOn: 'words', stagger: 3, speed: 7, bounce: 0 }) },
    { id: 'b-blur', name: 'Blur in', data: look(fx(['blur', [40]], ['tracking', [40]], ['opacity', [0]]), { stagger: 1, speed: 6, bounce: 0 }) },
    { id: 'b-flip', name: 'Flip', data: look(fx(['rotationX', [-90]], ['opacity', [0]]), { stagger: 2, speed: 7, bounce: 1.5 }) },
    { id: 'b-scramble', name: 'Scramble', data: look(fx(['charOffset', [20]], ['opacity', [0]]), { order: 'random', stagger: 1, speed: 5, bounce: 0 }) },
    { id: 'b-typewriter', name: 'Typewriter', data: look(fx(['opacity', [0]]), { outProps: [], stagger: 2, speed: 200, bounce: 0 }) },
    { id: 'b-drop', name: 'Drop', data: look(fx(['positionY', [-120]], ['opacity', [0]]), { basedOn: 'words', stagger: 4, speed: 6, bounce: 2.5 }) },
    { id: 'b-spin', name: 'Spin', data: look(fx(['rotation', [-180]], ['scale', [0]]), { order: 'middle', stagger: 2, speed: 7, bounce: 1 }) },
  ],
  normalizeTextify,
);
