# Changelog

All notable changes to Sahaj. Versions follow [semantic versioning](https://semver.org).

## 1.4.0 (2026-12-12)

### Changed

- **Textify's page is simpler**, and shows the look before you use it:
  - A **preview** at the top plays the look on sample text: each piece coming in, a moment held,
    then going out, with the same timing as in After Effects. It plays while the pointer is over
    the panel; click it to play it again.
  - **Looks** are one click each, with **Random** beside them. Random now changes the look on the
    page (and in the preview) instead of putting it straight on the layers.
  - **Effects** are buttons: click Opacity, Scale, X Position, Y Position, Rotation, X and Y
    Rotation (3D), Blur, Tracking, Skew, Color or Scramble (More… adds Skew Axis, X and Y Anchor,
    Line Spacing and Character). **In** and **Out** each have their own, and **Mirror** gives the
    other side the same effects, so the text leaves the way it came in. Each chosen effect has one
    value with a slider.
  - **Untextify** (formerly Remove) takes it off the selected layers.
- X and Y Position (and X and Y Anchor) are separate effects; Scale and Blur are one value for
  both directions, and Line Spacing spreads the lines apart. Looks saved with 1.3.0 still load,
  converted.

## 1.3.0 (2026-12-12)

### Added

- **Textify** (Animate › Text): the selected text layers animate in and out one letter, word or
  line at a time. Choose what each piece comes in with, from fifteen properties (Opacity, Scale,
  Position, X and Y Rotation, Blur, Tracking, Fill Color, Character Offset and more), and how it
  leaves: not at all, the way it came in, or with properties of its own. Pieces go left to right,
  right to left, from the middle out or at random, a stagger apart, and settle with a speed and an
  optional bounce. Each layer gets two text animators ("Textify In" and "Textify Out") timed from
  its in and out points, and Stagger, Speed and Bounce sliders under Effects, so the look can be
  changed or animated there. Running it again replaces the look; Alt-click (or Remove) takes it
  off. Eight built-in looks (Pop, Rise, Blur in, Flip, Scramble, Typewriter, Drop, Spin), your own
  to save, and Random for a new one.
- Textify's extras, for any layer with a picture, not just text:
  - **RGB split**: red, green and blue copies that drift apart, set by the Split and Jitter
    sliders on a control null. At a Split of 0 they add up to the layer exactly.
  - **Reflection**: a mirrored copy under the layer that fades away.
  - **Shadow**: a soft, squashed shadow on the floor under it.
  - **Clip to box**: the layer goes into a composition its own size, so anything moving outside
    it is hidden (for text that slides in from out of view).

  The copies follow the original's text and opacity.

## 1.2.0 (2026-12-09)

### Added

- **Inertia** and **Bounce** (Easing, in a new Overshoot section). Where a move arrives at a
  keyframe with speed and stops there, Inertia carries it on past the keyframe and swings it
  back, dying down like a spring; Bounce bounces it back off the keyframe like a ball, each bounce
  lower. The overshoot is written as keyframes you can edit (at each turning point, on whole
  frames, shaped to follow the curve) or added as a live expression. A preview draws the curve
  and where the keyframes will go.
- **Loop** (Animate, in a new Motion section): cycle, ping-pong, offset or continue, after the
  last keyframe, before the first or both, as a live `loopOut` / `loopIn` expression.
- **Wiggle** (Motion): frequency and amount, X or Y only, a seed, a seamless loop, and Frequency
  and Amount sliders on the layer for each wiggled property, to change or animate it there.
- **Beat Markers** (Animate › Timing): After Effects measures how loud the selected music is over
  the work area, and Sahaj puts a marker where each beat starts, on the layer or the
  composition, with a sensitivity and a shortest gap. With Marker Motion, animation lands on
  every beat.
- **Split Text** (Animate, in a new Text section): a text layer per letter, word or line, each
  exactly where it was, with the anchor point in the middle of each piece or where the original
  had it.
- **Counter** (Text): text layers count from one number to another, from the current time, with
  decimals, a thousands separator, a decimal mark, text before and after, and an ease into the
  last number. The number is a keyed slider on the layer, so the count can be retimed there.
- **Connect Layers** (Animate › Rig): a shape layer draws a live line or curve through the
  selected layers in the order they were picked, or spokes from the first one, optionally closed
  and with Trim Paths to draw it on. It follows the layers as they move.
- **Follow Path** (Rig): the selected layers travel along a mask or shape path of the layer
  picked last, driven by a Follow Path slider keyed over the work area, optionally turning with
  the path. **Release** bakes the motion into keyframes and removes the rig.
- **Parent to Null** (Rig): one null, in the middle of the selected layers or on the first one's
  anchor point, that they all follow; every layer stays where it is.
- **Split Shapes** (Project › Organize): each top-level group of a shape layer becomes its own
  shape layer, exactly where it was.
- Presets on the Inertia, Bounce, Wiggle and Counter pages: a few built in (Springy, Rubber ball,
  Handheld, Dollars and more), and your own to save.

### Changed

- Releasing Vertex Nulls also removes the Solids folder After Effects made for them, when it is
  left empty.

## 1.1.0 (2026-12-09)

### Added

- **Vertex Nulls** (Animate, in a new Rig section): a null on every point of the selected shape
  paths or masks, parented to the layer. Move or animate a null and its point follows, curve
  handles included, through any shape groups around the path (position, scale, rotation and
  skew). **Release** deletes the nulls and keeps the shape, baking their motion into path
  keyframes when they move.

## 1.0.0 (2026-12-06)

The first release.

### Tools

- **Animate.** Marker Motion repeats the selected keyframes at every layer or composition
  marker: **Copier** plays the same move each time, **Grow** carries on from where the last one
  ended (Step, or the reference's running total, Integrate), as keyframes or a live expression
  that follows the markers. **Stagger** offsets layers or keyframes by an interval, as a chain
  with an overlap, or along a curve, in any order, in groups, or at random with a seed.
- **Easing.** Ease, Ease In, Ease Out, Linear and Hold; a cubic curve editor, exact influence
  per side, and a speed graph; an ease library with built-in and saved curves; Copy and Paste
  Ease (curve, influence, speed or both); Previous / Next Keys to walk a timeline; Key Clean.
- **Layout.** Align (to the composition, the selection or a key layer, including depth),
  Distribute, Arrange in rows or columns, composition guide grids (thirds, golden ratio, spiral,
  diagonals and more), anchor point tools and Flip, all measuring what you see.
- **Color.** Palettes that stay linked to the colors they set (ordinary expressions, so projects
  still open without Sahaj), Extract, Harmonies in OKLCH, Randomize, Cycle, Swap, Link and Unlink,
  Switch Palette, Replace across a selection, a composition or the project, and Adjust.
- **Project.** Sort Project into folders, Rename with patterns or find and replace (expressions
  that refer to the old names are updated), Reverse Order, Grab, Trash (clears switched-off
  effects and linking expressions from layers, keeping their current values if you like);
  composition settings, Crop to Layers, Decompose, Copy Comp; work area, trims and frame-snap
  stepping; Focus Groups that isolate sets of layers and put everything back exactly.
- **Customize.** What the panel opens on, tool names, density, time unit, tooltips and asking
  before deleting; favorites; tool order and visibility per category; your own `.jsx` / `.jsxbin`
  scripts as tools; a backup of everything in one file. **Sahaj Mini** shows your favorites as a
  slim bar that docks horizontally or vertically.

### Everywhere

- One undo step per action, a report of what changed, and warnings for what was left alone.
- Presets wherever a setting is worth keeping: built-in and your own, with import and export.
- Search every tool with Ctrl/Cmd+K. Modifier keys give each tool's variants (listed in its
  tooltip).
- Calm by default: pages open with their main choices and fold the rest into "More options",
  which says how many folded settings you changed; boards fold secondary tools behind "N more";
  explanations wait behind info marks.
- The easing Speed tab uses sliders scaled to the selected segment's speed.

### Release

- Free and open source under the MIT License. The extension carries its license and the
  licenses of the libraries it bundles (`THIRD-PARTY-NOTICES.txt`); the panel's Customize page
  credits its author.
- A signed `.zxp`, and a download with one-click installers for Windows and macOS
  (`npm run package`, see [docs/RELEASING.md](docs/RELEASING.md)).
