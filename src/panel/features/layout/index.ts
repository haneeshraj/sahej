import type { ToolDef } from '../../app/tools.ts';
import { notify } from '../../state/toasts.ts';
import { AlignPage, DistributePage } from './AlignPage.tsx';
import { ArrangePage } from './ArrangePage.tsx';
import { GridsPage } from './GridsPage.tsx';
import { AnchorPage, FlipPage } from './AnchorPage.tsx';
import { anchorConfig, flipConfig } from './config.ts';
import { otherTarget, removeGrids, runAlign, runAnchor, runArrange, runDistribute, runFlip, showGrids } from './actions.ts';
import type { Edge } from '../../../core/layout.ts';

const ALT_TARGET = 'Alt: align to the other target (composition or selection)';

function alignTool(id: string, title: string, icon: ToolDef['icon'], x: Edge | null, y: Edge | null, words: string): ToolDef {
  return {
    id: 'layout.align.' + id,
    category: 'layout',
    section: 'Align',
    title,
    description: `${title} of the selected layers, to the target set on the Align page.`,
    icon,
    page: AlignPage,
    run: (m) => runAlign(x, y, null, m.alt ? otherTarget() : undefined),
    hints: [ALT_TARGET],
    keywords: 'align ' + words,
  };
}

function anchorOption(key: 'masks' | 'rotationLock', title: string, icon: ToolDef['icon'], description: string, words: string): ToolDef {
  return {
    id: key === 'masks' ? 'layout.anchor.masks' : 'layout.anchor.rotationLock',
    category: 'layout',
    section: 'Anchor',
    title,
    description,
    icon,
    toggle: {
      on: () => anchorConfig.value[key],
      set: (v) => {
        anchorConfig.value = { ...anchorConfig.value, [key]: v };
        notify('info', `Anchor ${title.toLowerCase()}: ${v ? 'on' : 'off'}.`);
      },
    },
    keywords: 'anchor option ' + words,
  };
}

export const layoutTools: ToolDef[] = [
  {
    id: 'layout.align',
    category: 'layout',
    section: 'Align',
    title: 'Align',
    description: 'Align to the composition, the selection or a key layer, on any edge, center or depth.',
    icon: 'bounds',
    page: AlignPage,
    keywords: 'align 3d depth group key object first last selection composition',
  },
  { ...alignTool('left', 'Align Left', 'align-left', 'min', null, 'left edge'), more: true },
  alignTool('hcenter', 'Align Center', 'align-hcenter', 'center', null, 'horizontal center middle'),
  { ...alignTool('right', 'Align Right', 'align-right', 'max', null, 'right edge'), more: true },
  { ...alignTool('top', 'Align Top', 'align-top', null, 'min', 'top edge'), more: true },
  alignTool('vcenter', 'Align Middle', 'align-vcenter', null, 'center', 'vertical center middle'),
  { ...alignTool('bottom', 'Align Bottom', 'align-bottom', null, 'max', 'bottom edge'), more: true },
  {
    id: 'layout.distribute.h',
    category: 'layout',
    section: 'Distribute',
    title: 'Distribute H',
    description: 'Space the selected layers evenly from left to right (settings on the Distribute page).',
    icon: 'distribute-h',
    page: DistributePage,
    run: () => runDistribute('x'),
    keywords: 'distribute space spacing even gap horizontal',
  },
  {
    id: 'layout.distribute.v',
    category: 'layout',
    section: 'Distribute',
    title: 'Distribute V',
    description: 'Space the selected layers evenly from top to bottom (settings on the Distribute page).',
    icon: 'distribute-v',
    page: DistributePage,
    run: () => runDistribute('y'),
    keywords: 'distribute space spacing even gap vertical',
  },
  {
    id: 'layout.arrange',
    category: 'layout',
    section: 'Arrange',
    title: 'Arrange',
    description: 'Lay the selected layers out in a grid of rows or columns.',
    icon: 'arrange',
    page: ArrangePage,
    run: () => runArrange(false),
    keywords: 'arrange grid rows columns layout tile contact sheet',
  },
  {
    id: 'layout.grids',
    category: 'layout',
    section: 'Arrange',
    title: 'Grids',
    description: 'Show composition guides: thirds, golden ratio and spiral, diagonals, columns and more.',
    icon: 'grids',
    page: GridsPage,
    run: () => showGrids(),
    keywords: 'grid guides thirds golden ratio spiral overlay composition columns safe',
  },
  {
    id: 'layout.grids.remove',
    more: true,
    category: 'layout',
    section: 'Arrange',
    title: 'Remove Grids',
    description: 'Remove the Sahaj guide grids from the active composition.',
    icon: 'grids-off',
    run: () => removeGrids(),
    keywords: 'grid guides remove clear',
  },
  {
    id: 'layout.anchor',
    category: 'layout',
    section: 'Anchor',
    title: 'Anchor',
    description: 'Move the anchor point to any of nine points without moving the layer.',
    icon: 'anchor',
    page: AnchorPage,
    run: () => runAnchor(),
    keywords: 'anchor point pivot corner edge',
  },
  {
    id: 'layout.anchor.center',
    category: 'layout',
    section: 'Anchor',
    title: 'Center Anchor',
    description: 'Put the anchor point in the center of each selected layer, without moving it.',
    icon: 'anchor-center',
    run: () => runAnchor({ to: 'each', point: [0.5, 0.5] }),
    keywords: 'anchor point center center pivot',
  },
  {
    id: 'layout.anchor.average',
    more: true,
    category: 'layout',
    section: 'Anchor',
    title: 'Average Anchor',
    description: 'Give every selected layer the same anchor point: the average of their centers.',
    icon: 'anchor-average',
    run: () => runAnchor({ to: 'average' }),
    keywords: 'anchor point average shared pivot',
  },
  {
    id: 'layout.anchor.first',
    more: true,
    category: 'layout',
    section: 'Anchor',
    title: 'Anchor to First',
    description: 'Move the anchor point of the other selected layers to the first selected layer’s anchor point.',
    icon: 'anchor-first',
    run: () => runAnchor({ to: 'first' }),
    keywords: 'anchor point first pivot match',
  },
  {
    id: 'layout.anchor.last',
    more: true,
    category: 'layout',
    section: 'Anchor',
    title: 'Anchor to Last',
    description: 'Move the anchor point of the other selected layers to the last selected layer’s anchor point.',
    icon: 'anchor-last',
    run: () => runAnchor({ to: 'last' }),
    keywords: 'anchor point last pivot match',
  },
  { ...anchorOption('masks', 'Include Masks', 'anchor-masks', 'On: the anchor tools find a layer’s bounds from what its masks show.', 'masks bounds'), more: true },
  { ...anchorOption('rotationLock', 'Rotation Lock', 'anchor-lock', 'On: anchor corners and edges are the layer’s own, turning with it. Off: the upright bounds of the rotated layer.', 'rotation lock rotated'), more: true },
  {
    id: 'layout.flip.h',
    category: 'layout',
    section: 'Transform',
    title: 'Flip Horizontal',
    description: 'Mirror the selected layers left to right, in place.',
    icon: 'flip-h',
    page: FlipPage,
    hints: ['Shift: flip the selection as a group'],
    run: (m) => runFlip('h', m.shift ? !flipConfig.value.group : undefined),
    keywords: 'flip mirror horizontal',
  },
  {
    id: 'layout.flip.v',
    category: 'layout',
    section: 'Transform',
    title: 'Flip Vertical',
    description: 'Mirror the selected layers top to bottom, in place.',
    icon: 'flip-v',
    page: FlipPage,
    hints: ['Shift: flip the selection as a group'],
    run: (m) => runFlip('v', m.shift ? !flipConfig.value.group : undefined),
    keywords: 'flip mirror vertical upside down',
  },
  {
    id: 'layout.flip.both',
    more: true,
    category: 'layout',
    section: 'Transform',
    title: 'Flip Both',
    description: 'Mirror the selected layers both ways (a half turn), in place.',
    icon: 'flip-diag',
    page: FlipPage,
    hints: ['Shift: flip the selection as a group'],
    run: (m) => runFlip('both', m.shift ? !flipConfig.value.group : undefined),
    keywords: 'flip mirror diagonal both rotate 180',
  },
];
