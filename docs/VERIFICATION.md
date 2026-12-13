# Verification

What is checked, how to run it, and the latest results.

## Latest results (2026-12-12)

| Check | Command | Result |
|---|---|---|
| Types: panel, host against ES3 + After Effects types, and the unit tests | `npm run check` | Pass |
| Unit tests of the shared planning code and the panel's pure helpers | `npm test` | 72 / 72 pass |
| Build, with the ES3 parse and the scan for APIs ExtendScript lacks | `npm run build` | Pass |
| Integration tests in After Effects 2025 (25.5), Windows | `npm run test:ae` | 115 / 115 pass, 164 s |
| Panel screenshots in headless Chrome with the simulated host | `npm run screenshots` and a development script | Every board and page reviewed, no page errors |
| Release package: signed, verified, installed and removed | `npm run package -- --self-signed` | 1.3.0: signature verified; the download unzipped, installed and uninstalled against a scratch folder |

The integration tests ran on the current host script, Textify included.

## Unit tests (`tests/unit`)

Pure code from `src/core` and the panel's pure helpers, with Node's test runner. `npm run check`
type-checks the tests too (`tsconfig.test.json`).

- **rename**: tags, index modifiers (padding, start, reverse, timeline order) and find and replace.
- **expressions**: reference rewriting after a rename: scope (`thisComp` only inside the renamed
  composition), whole names only, one pass (A→B and B→C never makes A into C), quote escaping,
  names such as `constructor`.
- **focus**: focus and unfocus plans and their exact restore.
- **color**: hex, HSB and OKLCH round trips, adjustments, perceptual distance, nearest and
  dedupe, harmonies, seeded randomness, readable text color, ASE files round trip.
- **animate**: stagger order, groups, shuffles, interval and graph timing; ease conversion both
  ways and influence limits; marker motion plans, grown values and live expression detection.
- **layout**: layer matrices against After Effects' transform order, bounds (including bezier
  extremes), align, distribute, and every guide grid staying inside the frame.
- **vertex-nulls**: shape group matrices against bounds measured in After Effects (skew
  included); the rig expression run in Node (no jump through nested groups, a moved null moves
  its point, a deleted null leaves its point); null names read back from the expression; unique
  names; and the frames a bake keeps.
- **motion**: loop expressions for each side; wiggle expressions run in Node (numbers or slider
  names, a seamless loop, one axis only); Counter formatting against its expression for every
  option, including the 32-bit slider rounding at the first and last numbers; the overshoot
  curves (Inertia carrying on at the arriving speed and dying down, Bounce coming back lower and
  shorter each time), keyframes that draw the same curve as After Effects' Bezier segments, land
  on frames, stop before the next key and settle at rest, and the live expression only where the
  motion stops; beats found where kicks start, quiet ones only when sensitive, and the shortest
  gap keeping the stronger of two.
- **rig**: the Connect Layers expression (a point at each layer, curves parallel to the
  neighbours, closed loops, missing layers dropped); the Follow Path expression through nested
  shape groups into the follower's space, open paths stopping at the end and closed ones
  wrapping, along a mask, and turning with the path on top of the layer's own rotation; splitting
  text into letters, words and lines with their ink boxes, lines a text box wrapped, emoji kept
  whole, and a glyph count that does not match leaving the layer alone.
- **textify**: the timing expressions run in Node: each piece waits for its turn after the in
  point and settles (with and without a bounce), Out ends with the last piece back on the
  layer's last frame, the four orders (the middle out, a seeded random that stays the same every
  frame), other slider names and the comment line; recipes cleaned and defaulted, looks saved by
  1.3.0 converted, X and Y Position sharing one animator property, the value and pivot for every
  effect, and random looks that come out already clean. The page's preview: the sample split into
  pieces as After Effects counts them, its timing matching the expressions', and what each effect
  does to a piece.
- **panel-state**: stored settings merged over defaults, the "N changed" count of a folded
  section, and which tools a board section folds away.

## Integration tests in After Effects (`tests/ae`)

`npm run test:ae` builds the host script and runs every case in `tests/ae/cases/*.jsx` inside a
**separate** After Effects instance (started with `-m`, so an After Effects you have open is never
touched). Each case builds its own project, calls the host exactly as the panel does, and returns
what After Effects ended up with; `tests/ae/expect.mjs` holds the expected results.

| Area | Cases | What they establish |
|---|---|---|
| Layout | 20 | Layer matrices against After Effects; align (to the composition, as a group, to the selection, with keyframes, parented, 3D); distribute; arrange, also live; anchor (center, rotation lock, animated, to first, masks); flip (3D, as a group, keyframed) |
| Color | 15 | Applying to shapes, text and solids; link and unlink; finding color properties; extract, replace, adjust, swap, randomize, cycle, switch palette, select linked |
| Project & Compositions | 16 | Sort, rename with expression updates, reverse, grab, trash, composition settings, crop, decompose, copy, work area, trim comp (to the work area and to layers, with time remapping), trim layers, step, focus groups |
| Stagger | 12 | Layers by interval, from the bottom in groups, chained, from the playhead backwards, by graph, over the work area, in picked order, at random; keyframes across layers, per layer, and colliding |
| Marker Motion | 10 | Copier at layer markers and with eases, Grow at composition markers and cut at the next marker, clearing a copy's range, live Copier, Grow, Integrate and replacing a live expression |
| Vertex Nulls | 10 | A null per point with no jump, parented, timed and selected; nested groups with scale, rotation and skew (each null pulled far out becomes the corner of the shape's `sourceRectAtTime`); masks on a rotated 3D layer against `toWorld`; skipped shapes and errors; taken names and Sahaj's Rename; selecting one group; releasing a still, an animated (baked) and a keyframed rig, from one of its nulls, and keeping a null another layer is parented to |
| Motion | 4 | Loop (cycle, ping-pong, remove); Wiggle within its amount, Y only, a seamless loop, per-property sliders that drive it and go with it, separated dimensions; Inertia and Bounce live against the analytic curve, and as keyframes: where they go, how After Effects draws them, an eased-in move and a move that carries on |
| Text and audio | 5 | Beat Markers on a generated track (every kick found, a quiet one at high sensitivity only, other markers kept, the measuring null and its solid and folder removed); Counter formatting, keys and exact ends; Split Text into letters (each within 0.5 px of the glyph After Effects draws), lines of wrapped paragraph text, and Split Shapes |
| Rig | 3 | Connect Layers through the layers in the order picked, below them, with Trim Paths and a stroke, following a moved layer; a closed curve; hub spokes; duplicate names refused; Follow Path ends on the path's ends, on a parented follower with separated dimensions, turning with the path, and Release keeping the motion; Parent to Null keeping every layer in place, in the middle, above the layers and spanning their time, under a shared parent, and at the first picked layer |
| Textify | 9 | Timing measured from the drawn text: each piece waits its turn and settles, a bounce swings past rest, the sliders under Effects drive it, and Out sends every piece back by the last frame; running again replaces only its own animators; Untextify keeps a slider another expression reads; all seventeen effects and their values, X and Y sharing one Position (and one Anchor Point) property, per-character 3D; selection errors; RGB split copies (channels, blend modes, offsets from the null's sliders, jitter, linked text); Reflection and Shadow meeting the text's bottom edge on a rotated, scaled layer and following its text and opacity; Clip to box keeping every corner in place |
| Easing | 7 | Cubic curves on 1D, overshooting and spatial properties, influence, easing every key, linear and hold, stepping through keyframe sets |
| Key Clean | 3 | Straight lines, a sine wave and hold keyframes |
| Grids | 1 | Drawing and removing the guide layer |

Layout, Color, Project, Stagger and Marker Motion each include an `errors` case, and Vertex Nulls a
`skips` case (counted above):
the error each tool reports for a missing selection, invalid settings or an item that is gone
(Color also checks that a failed call leaves no palette composition behind).

Options: `--only prj,col` (cases whose names start with these), `--timeout 900`, `--keep`
(leave the test instance open). Needs After Effects 2025 (or `SAHAJ_AE_EXE` pointing at
`AfterFX.exe`) and `PlayerDebugMode` set for CSXS.12. How the harness works:
[tests/harness/README.md](../tests/harness/README.md).

## Panel

`npm run preview` serves both panels in a browser with the simulated host in
`src/panel/host/mock.ts`, so every page can be tried without After Effects. During development the
pages were captured in headless Chrome (320 px wide, the narrow end of a docked panel) and
reviewed; that review found and fixed segmented controls stretching to fill the page, the color
palette and easing library sharing styles (which cut off swatch names), and two tool names too long
for their tiles. The 1.0 review of the decluttered pages found the curve editor's value readout
covering a handle when a curve reached the top of the graph; the readout now sits under the graph. The 1.2
review of the new pages shortened two tile names that were cut off (now Parent to Null and Split
Shapes), gave Loop's four types the full width, and drew Inertia's swings larger in its preview.

`npm run screenshots` regenerates the README images from the same simulated host
(`tools/screenshots.mjs`), and fails on any page error.

## Not covered

- macOS: the code has the macOS paths but has not been run on a Mac.
- After Effects versions other than 2025 (the manifest allows 23.0 and later).
- Panel interactions are checked by hand and by screenshots, not by automated assertions.
- Very large projects: the tools were not timed on projects with thousands of items or layers.
