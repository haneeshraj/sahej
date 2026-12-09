# Changelog

All notable changes to Sahaj. Versions follow [semantic versioning](https://semver.org).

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
