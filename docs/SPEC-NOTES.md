# Spec notes

The specification (v0.1) asks for research that separates confirmed behaviour from assumptions,
and for differences between the written requirements and the reference behaviour to be named
rather than silently resolved. This file does that, and records the decisions taken where the
spec left room, the known limits, and the After Effects behaviour the code works around.
The research behind it is in [docs/research](research), one file per feature, with every
statement marked CONFIRMED or INFERRED. References were studied for behaviour only: no code,
interface or text was copied.

## Where the spec and the references differ

| Spec item | The spec says | The reference does | Sahaj |
|---|---|---|---|
| 3.1 Grow | Each repetition starts where the last ended: 100→120, 120→140, 140→160 | SyncAssistant's Grow ("Integrated (additive)" in its preset) is the running integral of the repeated animation: the keys act as a speed pulse | Both. **Step** (default) is the spec's table, as keyframes or a live expression. **Integrate** is the reference's behaviour, as a live expression only (it has no keyframe form) |
| 3.1 Output | Keyframes copied to each marker | The reference works through expressions; its Copier restarts the animation at each marker | Keyframes by default; a live expression with Shift or the page option. The live form follows marker changes without running the tool again |
| 3.1 Source | Inspect the reference source | The panel script ships compiled (`.jsxbin`) | Not decompiled. The behaviour was established from the expressions in the reference's FFX preset, which hold the Copier and Grow logic |
| 3.2 Randomize | Repeatable randomization "where appropriate" | Randomize, no seed | A seed was added: the same seed gives the same order |
| 3.3 Next Ease | "Cycle through or apply subsequent easing configurations" | The Previous / Next arrows select the previous or next set of keyframes of the same size, to walk a timeline | **Previous Keys / Next Keys** follow the reference |
| 3.3 Ease Influence | Manipulate keyframe influence | The page of that name is the reference's Value Graph (curves that can overshoot) | **Influence** sets exact influence per side; overshooting curves are drawn in **Cubic Graph**, whose handles range from -0.6 to 1.6 |
| 3.4 Grids | Arrange elements according to structured layouts | A composition overlay of guides (thirds, golden ratio, diagonals...); no layer is moved | **Grids** draws guides into one locked guide layer. Laying layers out in rows and columns is **Arrange** |
| 3.4 Arrangement | "Different ordering and layout operations" | Grid arrangement only | **Arrange** is a grid (rows or columns; a count, as many as fit, or as many as a size allows; uniform cells or each layer's own size), and can rerun live while its settings change. Reversing the stacking order is **Project > Reverse Order** |
| 3.6 Grab | "Retrieve or manage project elements" | Selects the properties selected on one layer on every selected layer | Follows the reference |
| 3.6 Reverse | "Which elements or properties it operates on" | Reverses the stacking order of the selected layers | Follows the reference: only the selected layers trade places; layers between them stay put |
| 3.5 Color | Study Ray Dynamic Color thoroughly | Its first-party pages refused automated reading (HTTP 403) | Its behaviour comes from secondary sources, marked as such in research/color.md. The Color tools are Sahaj's own design built on that understanding |

## Decisions where the spec left room

### Across the extension

- **Calm by default.** Every page opens with its main choices only. Secondary settings sit in a
  "More options" fold at the end of the page; it remembers whether it was opened and, while
  closed, says how many of its settings differ from the defaults ("2 changed"), so nothing
  applies unseen. Explanations are info marks (i) beside a section or context line instead of
  paragraphs; they answer to hover, click and keyboard focus, even with tooltips switched off.
  On the boards, each section shows its main tools and folds the rest behind an "N more" tile,
  only when that hides two or more tools. Search, Favorites and Customize list every tool, and
  Customize can still hide or reorder them.
- **Clicks and modifiers.** A click runs a tool with its current settings; a chevron opens its
  page; tools that need settings open their page. No reference documents modifier keys, so
  Sahaj's are its own; each tool's tooltip lists them.
- **One undo step** per action (`Sahaj: <tool>`), closed even when the action fails.
- **Reports.** Every action returns a one-line summary and warnings for what it left alone.
  Nothing is skipped silently.
- **Asking first.** Trash counts what it will remove and asks; Sort asks when it is set to delete
  unused footage or emptied folders, and Decompose when it is set to delete precomps left unused.
  Customize > "Ask before deleting things" turns the questions off. Everything stays undoable.
- **Time unit.** Offsets, intervals and durations use frames or seconds everywhere, set once in
  Customize.
- **Presets** (spec 2.4) where a configuration is worth reusing: Stagger recipes, the ease library
  (built-in and saved curves), Arrange, Grids, color palettes, Sort folder layouts, Rename patterns
  and composition sizes. Built-in presets are read-only; user presets can be saved, loaded,
  renamed, overwritten, deleted, imported and exported, with one shared preset bar. Marker Motion
  has none, as the spec says.
- **What the user cannot see is left alone.** Color tools skip switched-off effects, shape groups,
  fills and strokes, and properties that cannot take an expression (such as the 3D material colors
  of a 2D layer).

### Marker Motion (3.1)

- Marker source: layer markers (each layer's own) or composition markers; Alt flips the source
  for one click.
- A marker that coincides with the selected keyframes is skipped (the source animation already
  plays there). With "Stop at the next marker" (on by default) a repetition that would run into
  the next one ends where the next starts.
- Copier keeps values, spacing, interpolation and ease. Existing keyframes inside a copy's range
  are replaced ("Replace keys in each copy's range", on by default); the source keyframes are
  never changed.

### Stagger (3.2)

- Order: top, bottom or selection order; ascending or descending; groups of N move together.
- In-point mode starts each item one interval after the previous; out-point mode chains items, each
  starting where the previous ends minus the overlap. Results snap to frames.
- The graph page maps item order to start time along a curve, between the first and last start,
  over a custom duration or the work area (the work area disables alignment, as the spec says).

### Easing (3.3)

- Curves are stored normalised (cubic-bezier) and converted per segment into After Effects' speed
  and influence, so one curve fits any distance and duration. Influence is clamped to
  0.1–100 %, After Effects' range.
- Paste Ease writes the curve, influence only (Alt), speed only (Shift) or both (Ctrl/Cmd).
- Key Clean removes keyframes that do not change the animation within a tolerance.

### Layout & Transform (3.4)

- Bounds are each layer's visible rectangle in composition space at the current time, through
  parents, with options for stroke extents and masks.
- Align targets the composition, the selection or a key layer (which stays still); Distribute
  spaces evenly between the outermost two, or by a fixed gap.
- Anchor tools move the anchor point without moving the layer (keyframes included), with Rotation
  Lock and Include Masks, the two options the spec lists.
- Flip mirrors around each layer's bounds centre, or the selection's with Shift; the animation
  flips with it.

### Color (3.5)

- **Live palettes.** A linked color is an ordinary expression that reads a Color Control in the
  `Sahaj Palettes` composition, so editing a swatch recolors every layer using it, and the project
  keeps working where Sahaj is not installed. Live Link can be turned off to apply plain values.
- Harmonies turn hue in OKLCH, so colors keep an even lightness; perceptual distance drives
  Replace's tolerance, Link's nearest swatch and Switch Palette's nearest mode.
- Adjust leaves linked colors alone and says so: they follow their swatch, so the palette is the
  place to adjust them.
- Randomize never gives neighbours the same color; Cycle moves linked colors to the next swatch.
- Palettes import and export as Adobe Swatch Exchange (`.ase`), shared with Illustrator,
  Photoshop and Adobe Color.
- Sort leaves the `Sahaj Palettes` composition where it is.

### Project & Compositions (3.6)

- **Sort** files every item by kind into folders (names may nest with `/`), can label items by
  kind, work inside the selected folder only, delete emptied folders and unused footage, and
  leaves alone the names or `*` patterns the user lists. Alt previews without changing anything.
- **Rename** works on layers or project items, by pattern or find and replace (case, regular
  expressions). Tags: `[name] [index] [text] [source] [comp] [parent] [upper] [lower] [title]`;
  index modifiers combine (`[index:3=0<]`: three digits, from 0, counting down; `#` uses timeline
  order instead of the order the layers were picked). The preview lists every item, not just the
  first. With "Update expressions" on, references to the renamed names are rewritten.
- **Trash** removes switched-off or all effects, and link or all expressions, optionally keeping
  the current values; it counts first and asks.
- **Composition** changes size, pixel aspect, frame rate (23.976, 29.97 and 59.94 as exact
  x/1001 rates) and duration; layers keep their place relative to a chosen point of the frame.
- **Crop to Layers** fits the composition around the selected layers with padding, optional even
  dimensions and stroke extents. Layers keep their place in the picture.
- **Decompose** puts a null in the precomp layer's place carrying its transform; the released
  layers hang from it, keep their timing and parenting, take its opacity through an expression
  when it fades, and can receive copies of its effects. "Everywhere" decomposes every use of the
  precomp; the precomp can be deleted once unused.
- **Copy Comp** copies a composition with every composition nested in it (each nested one once,
  however often it is used), shares the footage, names copies with a prefix and suffix, can put
  them in a folder, point their expressions at the copies and open the copy. Alt gives the
  selected precomp layers their own copies in place.
- **Timeline**: the work area fits the selected layers, their keyframes or the whole composition.
  Trim Comp cuts the composition to its work area or its layers, moving layers, keyframes and
  markers with the cut, and shifts the precomp layers that use it elsewhere so they keep showing
  the same frames at the same moments (time remapping included). Trim Layers trims in and/or out
  points to the first and last keyframes or to the work area. Step moves the playhead, the work
  area start, its end or the whole work area by the frame snap (5 frames by default; Shift, Ctrl
  and Alt pick which).
- **Focus groups** are per composition and stored in the project file (its XMP metadata), with
  membership by layer id, so renaming or reordering layers keeps them. Focus works in the viewer
  (the other layers' video switches off), the timeline (the other layers become shy and shy layers
  hide) or both. Focus records what it changed and Unfocus puts back exactly that, even after the
  project is saved and reopened. The spec's "Focus Composition" is called **Focus Viewer**, since
  it acts on what the viewer shows. Beyond the spec's eleven tools there are **Unfocus**,
  **Grab Group** (Grab across a group) and **Label Group** (the group's label color on its
  layers). Group tools act on the ticked groups, or on the groups of the selected layers, or on the
  only group.

### Customize (3.7)

The spec leaves this open. Built: what the panel opens on, tool names (auto, always, never),
density, time unit, tooltips, asking before deleting; favourites shown in the Favorites tab and
in **Sahaj Mini** (a dockable bar that lays itself out horizontally or vertically); per-category
tool order (drag) and visibility (hidden tools still come up in search); a backup of settings,
favourites, scripts and presets in one file; and user scripts (`.jsx` / `.jsxbin`) that become
tools, with a choice of icon and of wrapping the run in one undo step.

Not built, by decision (ideas in research/customize.md): named custom toolbars, user image icons,
in-panel keyboard shortcuts and a recent-tools row. Each would add another surface to a panel
that 1.0 deliberately keeps quiet; Favorites, Sahaj Mini, per-category order and visibility, and
search cover the same needs.

### Vertex Nulls (added after 1.0, not in the spec)

- **What gets nulls.** Selected Path or Mask properties first; else the paths inside selected
  shape groups or the Masks group (the innermost selected group, since After Effects lists the
  groups around a selection too); else every Bezier path of the selected shape layers, or the
  masks of other layers. Rectangles, ellipses and stars are skipped with a pointer to Convert To
  Bezier Path, and a path that already has an expression is left alone.
- **One null per point**, parented to the path's layer without compensation, so a null's
  Position is its point in the layer's own space and the nulls move, turn and scale with the
  layer. The nulls of one path share one small solid ("Vertex Null", 20 px by default, anchor in
  the middle), sit just above the layer in point order, match its in and out points, and are 3D
  when the layer is.
- **The expression** brings each null's anchor into the layer with `toWorld` and `fromWorld`,
  then undoes the shape groups around the path, outermost first, so nested groups with any
  position, scale, rotation or skew work. Each point has its own `try`: a deleted null leaves its
  point where the path has it instead of breaking the shape. The curve handles stay the path's own.
- **Checked before it is kept.** Straight after rigging, the path must not move (within 0.01 px)
  and the expression must run without an error; otherwise the rig is taken back and reported.
- **Names** follow the layer, plus the path when one layer gets several rigs ("Blob · Path 2 ·
  Point 1"). When any name of a rig is taken, the whole rig gets a number ("Blob (2) · Point 1"),
  so every reference is unique.
- **Release** finds rigs from selected paths, layers, or any selected null. A still rig writes the
  current shape (or rewrites each existing keyframe); a moving rig is baked frame by frame over the
  layer's time, keeping the frames that change and the ends of held stretches. Nulls that other
  layers are parented to are kept, with a warning; the rest are deleted, and their solid with them
  once nothing uses it.

### Added in 1.2 (not in the spec)

- **One rule for what an expression tool works on.** Loop, Wiggle and the live overshoot take the
  selected properties; with none selected, they take what each selected layer offers (Loop and
  overshoot: every property with two or more keyframes; Wiggle: Position, or X, Y and Z when
  separated). Each expression starts with a `// Sahaj <tool>` line, so Remove takes away only
  Sahaj's own and running a tool again replaces its own silently. Replacing anyone else's
  expression is reported, and an expression After Effects rejects is taken back.
- **Inertia and Bounce** start where a move arrives at a keyframe with speed and stops there: the
  last keyframe, or one followed by a keyframe of the same value. The arriving speed is measured
  from the two whole frames before the keyframe. A move arriving at under 2% of its average speed
  counts as eased in, at rest, and gets nothing (the report says why). Inertia is a damped sine,
  `amount × speed ÷ ω × sin(ωt) × e^(−decay·t)`; Bounce is a train of parabolas, each keeping
  `elasticity` of the last one's speed and lasting that share of its time. The live expression
  and the keyframes come from the same code. Keyframes go on each turning point (and where a
  bounce lands), snapped to whole frames, stopping before the next keyframe and the layer's end;
  their speeds and influences are fitted so After Effects' Bezier segments follow the curve
  (within 2% of the swing in the unit tests). Bounces shorter than two frames are not drawn.
- **Wiggle** blends the wiggle at `t` with the wiggle one loop earlier to loop seamlessly. Its
  sliders are named after the property ("Position Wiggle Amount"), so wiggling Rotation later
  leaves the Position wiggle alone; X, Y and Z of a separated Position share one pair. Removing a
  wiggle removes its sliders once no other expression on the layer reads them.
- **Beat Markers** use After Effects' own loudness measure (Convert Audio to Keyframes) over the
  work area, one value per frame, rather than reading the audio file, so any format After
  Effects plays works. A beat is a rise in loudness that stands out from the rises in the second
  around it and from the track's largest rise; sensitivity lowers both bars. Of two beats closer
  than the shortest gap, the stronger stays. Markers are named "Beat"; running it again replaces
  the "Beat" markers in the work area and leaves every other marker.
- **Split Text** measures where After Effects draws each character (Create Shapes from Text,
  deleted straight after), so every piece lands where its characters were, with kerning,
  tracking and wrapped paragraph text. Each piece is a copy of the layer (font,
  style, effects, masks, keyframes and text animators come along) with its Source Text replaced
  and any Source Text keyframes or expression removed. Spaces are left out. A layer whose drawn
  characters do not match its text (a ligature, a joined script) is left alone with a warning,
  and more than 500 pieces is refused in favour of words or lines.
- **Counter** keeps the number on a Slider Control named "Counter", keyed from the first number
  to the last from the current time (eased into the last one by default), and formats it in the
  Source Text expression. A new centered text layer is made when no text layer is selected.
- **Connect Layers** draws one shape path per spoke, or one through all the layers, from each
  layer's anchor point in composition space (`toComp`), so parented and 3D layers work; curves
  are Catmull-Rom splines. Layers are referred to by name, so duplicate names are refused, and
  cameras and lights are skipped.
- **Follow Path** finds the path in a selected Path or Mask Path property, else on the last
  layer picked. The followers read the path through its layer and any shape groups around it,
  so the path can be moved, animated and reshaped. The Follow Path slider runs from 0 to 100
  linearly over the work area; on a closed path values past 100 wrap around, on an open path they
  stop at the end.
- **Parent to Null** puts the null in the middle of the selected layers' bounds (or on the first
  layer's anchor point), above the top layer, from the earliest in point to the latest out
  point, 3D if any of the layers is, and under their shared parent when they have one.
- **Split Shapes** makes one copy of the layer per top-level group, each keeping only its group,
  named after it.

### Textify (added after 1.2, not in the spec)

- **Two animators, values written in.** Each layer gets "Textify In" and "Textify Out", each with
  the chosen effects set to where a piece starts (In) or ends (Out), and one Expression Selector
  whose Amount is the timing. The values live on the animator properties themselves, where After
  Effects shows them, rather than on an effect control per property. With no Out effects the
  text stays on and there is no Out animator.
- **The page** is kept short: a Textify button, looks, the effects as buttons for In and for
  Out, Mirror (the other side gets the same effects, so the text leaves the
  way it came in), Random and Untextify. A preview plays the look on sample text from the same
  math as the expressions (`src/core/textify-preview.ts`), as if the title were 100 px; it plays
  while the pointer is over the panel and rests on the settled text otherwise.
- **One value per effect.** X and Y Position are separate effects that share the animator's
  Position property (and X and Y Anchor its Anchor Point); Scale and Blur take one value for both
  directions; Line Spacing sets its Y. Looks saved with 1.3.0, which kept X and Y together and
  said how the text leaves with an Out mode, are converted when they load.
- **The timing.** A piece waits at 100% until its turn, `rank × stagger` after the layer's in
  point, then settles as `100·e^(−speed·t)·cos(2π·bounce·t)`, overshooting past rest when Bounce
  is above 0 (After Effects takes the negative amounts). Out plays the same backwards so the last
  piece is back at 100% on the layer's last frame. Rank comes from the order: left to right, right
  to left, the middle out (`floor(|i − (n + 1) / 2|)`), or random (`seedRandom(i, true)`, the same
  order every frame). The stagger is in frames. Stagger, Speed and Bounce are sliders under
  Effects that the expressions read, so they can be changed or keyed there; a clashing effect name
  gets a new one ("Textify Speed 2") and the expressions follow it.
- **Pieces and pivot.** Characters leave spaces out (Based On: Characters Excluding Spaces). The
  pivot (Anchor Point Grouping) follows the pieces unless set: each character, word or line turns
  and scales around itself. X or Y Rotation turns on per-character 3D, with a warning.
- **Running it again** removes the animators whose selectors carry a `// Sahaj Textify` line and
  builds new ones; other animators and effects are left alone. Removing it also removes the
  sliders once no expression on the layer reads them.
- **Random** picks one or two moves, usually with Opacity, sometimes a color, and a timing that
  suits the pieces (a shorter stagger for letters than for lines). Out usually mirrors In. It
  changes the look on the page; Textify puts it on the layers.
- **RGB split** makes three copies with Set Channels keeping one channel each. The lowest (red)
  keeps the layer's blend mode and the other two add onto it, so at a Split of 0 they add up to
  the layer exactly over any background (checked in a render, within 1/255). Their positions read
  the Split and Jitter sliders on a control null. The original is hidden, and the copies show its
  text through a Source Text expression.
- **Reflection and Shadow** are copies parented to the layer and flipped about its bottom edge
  (the shadow squashed to 40%), with an opacity expression that follows the layer's. The
  reflection fades through a feathered mask; the shadow is filled black and blurred.
- **Clip to box** measures the layer as set (text animators off), precomposes it into a
  composition the size of that box and moves the box layer so nothing shifts on screen. Parented
  and 3D layers are skipped.

## Decisions confirmed at the 1.0 review

- **Grow** keeps **Step** (the spec's table) as the default; **Integrate** (the reference's
  running total) stays available as a live expression.
- **Previous / Next Keys** keep the reference's behaviour: they select the previous or next set of
  keyframes of the same size, rather than cycling through ease presets.
- **Customize** gets no further surfaces (see above).
- **The interface was decluttered** (see "Calm by default"), and the Speed tab of the easing page
  uses sliders, whose range follows the selected segment's average speed, instead of bare number
  fields; any value can still be typed.

## Known limits

- **Rename expression updates** cover `thisComp.layer("A")` inside the renamed layers'
  composition, `comp("C").layer("A")` from any composition, `comp("C")` and `footage("F")`.
  Names built at run time (variables, concatenation) cannot be found and are not rewritten.
  References by index are unaffected by a rename anyway.
- **Decompose** leaves time-remapped and time-stretched precomps as they are. It warns when the
  precomp layer's blending mode, 3D, masks or track matte cannot carry over, when cameras inside
  are left out, and when released adjustment layers will also affect layers below.
- **Trim Comp** warns where eased time remapping had to be cut and where time remapping is driven
  by an expression.
- **Crop to Layers** does not move the precomp layers that use the composition elsewhere: they
  show the cropped frame from then on (the tool warns).
- **Focus groups** belong to one composition; layers copied to another composition get new ids
  and are not members there.
- **Vertex Nulls** find their nulls by name, as After Effects' own Create Nulls From Paths does.
  Sahaj's Rename keeps the link; a script that only sets a null's name does not, and that point
  then stays where the path has it. A path whose point count changes between keyframes leaves the
  extra points unpinned. On a 3D layer, moving a null toward or away from the layer's plane does
  not move its point, which follows the null only along the plane.
- **Inertia and Bounce** need a move that arrives with speed: an eased-in keyframe has none to
  carry on. Their keyframes sit on whole frames, so at low frame rates a fast swing is drawn by
  fewer keys than the live expression shows. A spatial property overshoots along the direction
  it arrived in.
- **Expression tools refer to names.** Wiggle's sliders, the Counter slider, Connect Layers and
  Follow Path name the effects and layers they read, as After Effects' own expressions do.
  Sahaj's Rename keeps them working; a script that only sets a name does not. Connect Layers and
  Follow Path refuse layers (or paths beside each other) that share a name.
- **Beat Markers** look at the work area only, and find where beats start from loudness: a soft
  onset (strings, a pad) may not count as a beat, and a busy mix may need a lower sensitivity.
- **Split Text** has been tested with one style per layer. A layer whose drawn characters do not
  match its text (ligatures, joined scripts) is left as it was.
- **Counter** numbers stay within ±1,000,000, the range of a Slider Control, whose 32-bit values
  hold about seven significant digits: the first and last numbers always show exactly, the ones
  in between can be off in the seventh digit.
- **Follow Path** takes the first mask, else the first shape path, of the path layer; select a
  Path or Mask Path property to choose another. Rectangles, ellipses and stars count once they are
  converted to Bezier paths.
- **Textify** times the pieces from the layer's in and out points, so a layer trimmed shorter
  than the stagger and settle of all its pieces cuts the last ones short. Its extras are copies
  made once: running Textify again on the original does not change the copies (select them too).
  Clip to box measures the layer at the current time.
- **Platforms.** Tested in After Effects 2025 (25.5) on Windows. The macOS paths (data folder,
  `PlayerDebugMode`) are written but have not been run on a Mac.

## After Effects behaviour the code works around

Found by the integration tests in After Effects 2025 (25.5):

1. ExtendScript gives `||` and `&&` the same precedence and evaluates them left to right, and
   parses chained `a ? b : c ? d : e` left to right. The build parenthesizes both (and `??`, `|`,
   `^`, `&` when mixed) and refuses output with any left.
2. Its regular expression engine hangs on a starred group of alternatives, such as
   `((?::\d+|=-?\d+|<|#)*)` matching `#<`. Patterns use character classes and parse by hand.
3. A regular expression literal is one shared object in ES3, `lastIndex` included.
4. After Effects floors times to frames, so `45 * frameDuration` (1.4999999999999998 s at 30 fps)
   lands on frame 44. Frame times are computed as `(frame + 0.0001) * frameDuration`.
5. Setting `workAreaStart` at or past the current end lands one frame before the old end (the
   start keeps the length, clipped at the end). The work area is reset first, then set.
6. `workAreaDuration` rejects values below one frame and above the composition's duration.
7. Setting `inPoint` keeps the layer's length (the out point moves): in and out are set in the
   order that works for the direction of the change.
8. `copyToComp` refuses a layer with a parent or a linked expression while an undo group is open.
   Decompose clears both on the source for the copy and restores them on source and copy.
9. `setParentWithJump()` needs an argument (`null` to unparent). Assigning `.parent` compensates
   the transform; `setParentWithJump` does not.
10. `app.project.autoFixExpressions` only fixes expressions already flagged as broken, so Sahaj
    rewrites references itself after a rename.
11. Time remapping values must stay within the source's duration, and After Effects clamps remap
    keys when the source gets shorter. Trim Comp reads the keys first, then rebuilds them, adding
    keys where linear segments cross the cut.
12. Properties hidden in the timeline (the 3D material colors of a 2D layer) report
    `canSetExpression === false`; Color uses that to skip them.
13. Setting a layer's `name` from a script leaves the expressions that name it as they were, so
    Rename rewrites them itself, and Vertex Nulls relies on that.
14. Times between frames are rounded, so a value difference over a tenth of a frame is skewed
    (a move at 180 px/s measured 179.3). Overshoot measures the arriving speed over whole frames.
15. A Slider Control holds 32-bit floats (12345.6 reads back as 12345.5996) between −1,000,000
    and 1,000,000. Counter keeps numbers in that range and its expression snaps values within
    that rounding of the first and last numbers to them.
16. Convert Audio to Keyframes works on every enabled audio layer and adds a null, "Audio
    Amplitude", at the top of the composition, keyed every frame over the work area, plus a
    "Solids" folder in the project. Beat Markers enables only the chosen audio, reads the "Both
    Channels" keys, then deletes the null, its solid and the folder if empty, and restores every
    audio switch.
17. Create Shapes from Text turns the text layer off and puts "<name> Outlines" right above it,
    one group per drawn character in the text layer's space. Split Text measures the groups,
    deletes the outlines and turns the layer back on.
18. Adding or removing a property makes references to its sibling properties invalid, so Connect
    Layers, Split Shapes and Textify look a group up again after each change.
19. `comp.selectedLayers` lists layers in the order they were picked, which Connect Layers and
    Follow Path use for the line's order and the path layer.
20. Text and shape layers are not `instanceof AVLayer` in ExtendScript, though they have its
    properties. Textify's extras test for all three.
21. A text animator added by a script has no selector, and adding X or Y Rotation to one turns
    the layer's per-character 3D on by itself. Textify adds its Expression Selector, and notes
    whether 3D was on before it starts, to say when it turned it on.
