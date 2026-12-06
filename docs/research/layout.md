# Layout and transform tools: reference research (mtmograph Motion Studio) and ExtendScript notes

Sources (all fetched OK, 2026-12-06). Pages are thin marketing/doc stubs: they describe options, not algorithms. Everything about exact math, modifier keys, defaults and bounds is INFERRED unless stated.

- S1 https://mtmograph.com/products/motion/tools/align
- S2 .../tools/distribute
- S3 .../tools/arrange
- S4 .../tools/grids
- S5 .../tools/anchor (S6 center-anchor, S7 average-anchor, S8 anchor-include-masks, S9 anchor-rotation-lock, S10 anchor-to-first, S11 anchor-to-last: all six are the SAME text as S5, i.e. one Anchor tool with options; the variants are presets/entries of it)
- S12 .../tools/flip and https://motion-studio.mtmograph.com/ae-extension/tools/flip
- S13 https://motion-studio.mtmograph.com/llms-full.txt (docs, first 100k of 229k chars read; covers Align, Distribute, Arrange, Grids, Anchor; Flip not found in that range). Docs have a markdown form (append .md) and an MCP at https://motion-studio.mtmograph.com/~gitbook/mcp. Unread remainder of llms-full.txt (offset 100000) might hold more.
- Align/Distribute/Arrange/Grids are labelled "New!" (May 2026 release), part of Motion Studio (v1; successor of Motion 4). Nothing about modifier keys appears on any page except Cmd/Ctrl-click multi-select in Grids.

## Global (CONFIRMED S1-S3, S13)
- Save icon on a tool stores current parameters as the new defaults (Align, Distribute, Arrange explicitly). Factory defaults not published.
- Arrange has an Auto (lock icon) toggle: re-run on every parameter change.
- Tools can be pinned to a "Motion Mini" quick-access strip (S5-S11).

## 1. Align (S1, S13)
| Item | Behaviour | Status |
|---|---|---|
| Mode: Composition | Aligns each layer to comp edges/center | CONFIRMED |
| Mode: Selection | Aligns each layer to combined bounds of selection | CONFIRMED |
| Group (comp mode) | Selection treated as one block moved to chosen edge/center; relative positions preserved | CONFIRMED |
| To First (selection mode) | First selected layer locked; others align to it (key object) | CONFIRMED |
| Keyframe Alignment | Adds keyframe at CTI when aligning ("matches default AE behaviour"). Off = presumably sets value/offsets existing keys | CONFIRMED on/ INFERRED off |
| Ignore Text Animators | Excludes text position animators from bounds | CONFIRMED |
| Depth (3D) | Shown when any selected layer is 3D AND mode = Selection; 9-point grid becomes a cube. Front / Center / Back along Z, plus Z=0 (snap to comp Z=0 plane) | CONFIRMED |
| UI | 3x3 target grid: left/h-center/right x top/v-center/bottom (each click aligns on that axis; corner = both) | INFERRED (page does not describe grid; "edges and center") |
| Modifiers | None documented | CONFIRMED absent |
| Bounds | Not documented. Likely sourceRectAtTime(t,true/false) transformed to comp space incl. scale/rotation/parent | INFERRED |
| Z=0 and Front/Back are 3D-only; Front = smallest Z (nearest camera in AE since +Z is away) | INFERRED, verify |

## 2. Distribute (S2, S13)
- Needs 3+ layers for Auto, 2+ for Manual. CONFIRMED.
- Click horizontal or vertical distribute target to apply. CONFIRMED.
- Type Auto: even spacing between first and last layer of the selection. CONFIRMED. "First/last" most likely = extremes by position along axis, not selection order. INFERRED (ambiguous; Sahaj should sort by bounds position and pin the two outermost).
- Type Manual: fixed pixel gap between each layer's bounds (edge-to-edge gap). CONFIRMED. Order and starting anchor of the chain (which layer stays put) not stated; INFERRED: sort by position, keep first, chain others.
- Spacing (px): used only for Manual. No default/range published.
- Equal-gap (edge-to-edge) vs equal-center-to-center: page says "gap between bounds" for Manual; Auto presumably equal gaps. INFERRED.

## 3. Arrange (S3, S13) - a GRID layout, not circle/line/random
Only grid arrangement exists (no circle, random, spread). CONFIRMED by absence on page.
| Control | Effect |
|---|---|
| Apply button / Auto lock | run once / re-run on parameter change |
| Direction | Horizontal = fill rows left to right, wrap to next row. Vertical = fill columns top to bottom, wrap to next column |
| Layout | Count (fixed items per line) / Fit to Comp (as many per line as comp width, or height for Vertical, allows) / Custom Size (as many per line as a pixel size allows) |
| Items per Row / per Column | Count only (label follows Direction, INFERRED) |
| Custom Size (px) | Custom Size layout only |
| Gap (px) | spacing between items (single value; row/column gutters separate not mentioned) |
| Bounds | Cell: every cell = size of largest selected layer, each layer centered in its cell. Layer: each layer uses its own size plus gap (rows/cols can be ragged) |
- Requires 2+ layers. Fill order = selection order (INFERRED; layer-index order is the alternative). Origin of grid (top-left of selection bounds? comp?) not stated; INFERRED: top-left of the original selection bounds. Fit count formula INFERRED: n = max(1, floor((W + gap)/(cellW + gap))).
- Not documented: rotation/scale handling, 3D, keyframes.

## 4. Grids (S4, S13) - a COMP OVERLAY of composition guides, not a layout-of-layers tool
CONFIRMED: Open tool, pick grid(s), Run Grids overlays on the comp. Cmd/Ctrl-click multi-selects several grids (rules combine). Named grids: Rule of Thirds, Golden Ratio, V Arrangement, "and more" (photography-style grids). Options: flip a selected grid, change its column count (which grids support it unstated). Opacity, color, stroke width boxes: click or drag, live-updating. Remove Grids clears all grids from the comp. Premiere variant mirrors H/V (n/a).
NOT stated: rows/columns/gutters/cell sizing/fill order (no layer placement at all), defaults. INFERRED implementation: one shape layer (or guide/null-tagged layer) named for the grid, stroked paths, live parameters via expression-free property writes; Remove finds layers by a name prefix or comment marker.

## 5. Anchor family (S5-S11, S13)
One tool; moves anchor "without changing the layer's visual position in the composition" (CONFIRMED). Select 1+ layers, choose a position.
| Option | Effect | Status |
|---|---|---|
| Position grid (9-point) | Not mentioned on any page | CONFIRMED absent; a 9-point grid (center + edges + corners) is INFERRED as the "choose an anchor position" UI |
| Center | anchor at center of each layer | CONFIRMED |
| Average | anchor at average center of all selected layers (shared pivot, one point in comp space) | CONFIRMED; average of per-layer bounds centers vs of layer positions: INFERRED former |
| To First | anchor at the first selected layer (its center/anchor/position) | CONFIRMED text; exact reference point INFERRED |
| To Last | same, last selected | CONFIRMED |
| Rotation Lock | keeps layer's current rotation when anchor is repositioned | CONFIRMED; semantics with it off unstated. INFERRED: with lock, anchor/position compensated so rotation value unchanged and appearance unchanged; without it a shared pivot may be applied across layers |
| Include Masks | mask paths factored into the bounds ("Use masks when finding the bounds") | CONFIRMED |
- Default of toggles unknown. Keyframed anchor/position handling unstated.

## 6. Flip (S12)
CONFIRMED: mirrors selected layers across predefined axes. Axis: horizontal, vertical, diagonal. Group (only with 2+ layers): flips all layers as a group around their average point. Steps: select, choose axis, run. Group off: presumably each layer flips around its own center (INFERRED). Mechanism unstated; INFERRED: negate scale X (horizontal), scale Y (vertical), both (diagonal = 180 deg point mirror equivalent, or mirror across a 45-degree line: scale flip + rotation 90), and for group, also reflect positions about the group center. Keyframed scale/position handling unstated.

## Implementation notes for After Effects ExtendScript (Sahaj)

### Bounds
- `layer.sourceRectAtTime(t, includeExtents)` returns {top,left,width,height} in layer space BEFORE transforms, relative to the layer's own origin (not the anchor). Works for text, shape, solid/footage (0,0,w,h), precomp layers (0,0,compW,compH) and... for non-AV (null: 100x100 by default, camera/light: error). Wrap in try/catch and skip cameras/lights.
- includeExtents=true on shape layers includes stroke width, repeater, offset paths etc.; on text it includes paragraph box for box text. Use false for "tight" geometry, true for visible extents; expose as an option. Document in UI which default.
- Does not include masks. For Include Masks: iterate `layer.mask(i).maskPath.valueAtTime(t,false)` (Shape: `.vertices`, `.inTangents`, `.outTangents`), use vertex bounds (tangents ignored = approx, or sample beziers for exactness; add `maskExpansion` if wanted); mask mode None excluded; union masks (Add) and optionally intersect with layer rect. Masks are in layer space, same space as sourceRect.
- Effects/time-remap/layer styles can alter the rendered bounds; not captured. Accept.
- Text: sourceRectAtTime is paragraph-aware; text animators move glyphs but the rect includes them at time t only partially, hence "Ignore Text Animators" option: temporarily read bounds with animators ignored is not possible via API; alternative: compute from the Source Text document (`TextDocument`) or toggle `enabled` on animator groups, read, restore (undo-safe inside one undo group).
- Shape layer extents change over time; always use the current time (comp.time) consistently (and set the same t for all layers).

### Layer space -> comp space (no toComp in ExtendScript; expressions have toComp but scripting does not)
Compute manually for a local point p (in layer space):
1. q = (p - anchor) * scale/100 (per axis; for 3D, z too).
2. Rotate q by rotation (2D: Z rotation, clockwise-positive in AE's y-down space: x' = x cos r - y sin r, y' = x sin r + y cos r with r in radians works with y-down). 3D: orientation then X, Y, Z rotation in AE order (Orientation applied, then X rotation, Y rotation, Z rotation); build a 3x3 matrix.
3. Add position. 
4. If `layer.parent`, the position is in the parent's layer space: repeat steps with the parent's transforms (parent's anchor/scale/rotation/position applied to the point), recursively to the root. Note parenting uses parent's full transform including its anchor. 
- Use values at the current time (`prop.valueAtTime(t,false)`); scale can be negative (flip).
- Position separated dimensions: `position` is unusable when `transform.position.dimensionsSeparated` is true; read/write `xPosition`, `yPosition`, `zPosition` (via `property("ADBE Position_0")`, `_1`, `_2`).
- Corners: transform the 4 rect corners (rotation makes AABB bigger than the rect) and take the min/max for comp-space bounds.
- 3D layers: project in 3D; Align Z uses z of transformed corners (rect lies on the layer plane, so z extent comes from rotation/depth; text/shape with Orientation can have z extent). With a camera, screen alignment differs; Align in tool ignores camera (INFERRED).
- Use match names: "ADBE Transform Group", "ADBE Anchor Point", "ADBE Position", "ADBE Scale", "ADBE Rotate Z", "ADBE Orientation", "ADBE Rotate X/Y".

### Changing the anchor point without moving the layer
Let the new anchor in layer space be a'. Old anchor a, position P, scale S, rotation R (parent identity case):
- Layer point a' currently maps to comp (parent space) point P + R*S*(a' - a). So set anchor = a' and position = P + R*S*(a' - a). Verify: new transform maps a' to P_new, and it already was at that spot, so appearance is unchanged.
- With parents the position is in parent space, so compensation is in parent space as above (parent transform does not enter the formula). Correct and simpler: compute in the layer's own parent space only.
- Non-uniform scale and negative scale are handled by S. 3D: R includes orientation/X/Y/Z, a 3-vector.
- Shared anchor across layers (Average/To First/To Last): compute the target point in comp space, convert to each layer's local coordinates by inverting the layer's transform (and its parents'), then apply the above per layer. Inverse: local = A^-1 (S^-1 R^-1 (c - P)) + anchor... for 2D: d = c - P; local = anchor + S^-1 R^-1 d (per parent space). Parented: first bring c into parent space by inverse of the parent chain.
- Rotation Lock interpretation: if the tool were a "pivot move preserving rotation" it needs no rotation change anyway; the formula above never alters rotation. The option likely matters for layers where the user wants rotation to be treated as 0 for the bounds (compute bounds in unrotated space = layer-aligned bounds vs comp-aligned bounds). INFERRED: Rotation Lock on = compute target in the layer's rotated frame (box rotates with layer; "Center" is the same, corners/edges differ from the axis-aligned comp bounds). Confirm with user; both are cheap to implement.
- Keyframes: if anchor or position have keyframes, changing a single value would offset only the current key/(error "can't set value with keyframes"? Actually setValue() on an animated property throws). Use `setValueAtTime(t, v)` for each; to keep appearance constant across the whole animation, loop all keyframes (`numKeys`, `keyTime(i)`): for each key time k compute compensation with the values at k and `setValueAtKey(i, ...)`. If the other property (position or anchor) is animated with different key times, sample the union of key times and add keys. Expressions on position/anchor: skip with warning (`prop.expressionEnabled`), or `canSetExpression`. Scale/rotation animation also changes the compensation: general case needs key union across anchor, position, scale, rotation. Offer simple rule: compensate at current time; for animated cases, key union.
- Preserve key interpolation: setValueAtKey keeps types; spatial tangents of position keys may need re-setting with `setSpatialTangentsAtKey` since moving keys by a constant offset keeps tangents valid only if offset is constant (scale/rotation variant make it non-constant).
- Shape layers: layer anchor moved as above. For group-level transforms inside shape layers (Contents > Group > Transform), these have their own "ADBE Vector Anchor/Position" properties; the layer's sourceRect includes group transforms, so layer-level anchor works. Per-group anchor move: same formula using group's scale/rotation (skew ignored: warn).
- Camera and light layers: no anchor (lights/cameras have point of interest). Skip.

### Align / Distribute / Arrange
- Compute each layer's comp-space AABB at time t (see above). Align target: comp rect (0,0,w,h) or selection union (or first layer's AABB for To First). Delta = target edge - own edge, apply by adding delta (in comp space) to the layer position, converted into parent space when parented: delta_local = R_parent^-1 S_parent^-1 delta (2D). With no parent, position += delta.
- Group: use the union AABB of all selected as one block; same delta for every layer.
- Keyframe Alignment: if on, `position.setValueAtTime(t, new)`; if off and the property is animated, shift all keys by delta (loop keys) ; if static, `setValue`. If animated with Keyframe Alignment off, also fine to just offset keys. Separated dimensions: apply to x/y properties separately.
- Z alignment: shift `zPosition` (or Position[2]); front/back from transformed corner z.
- Distribute Auto: sort by AABB center (or min edge) on axis; keep first and last in place; gap = (last.max - first.min - sum of sizes of all) / (n-1)... exact formula: total free = (extentMax - extentMin) - sum(sizes); gap = free/(n-1); place successive edges. Manual: place layer k+1 min edge = layer k max edge + spacing, starting from first. Selection order issue: `comp.selectedLayers` is ordered by layer index, NOT click order. The "first/last selected" semantics of the reference cannot be obtained from the API; document that first = top-most in timeline (lowest index). Be explicit in UI.
- Arrange: sort by selection order (i.e., layer index), compute cells, then translate each layer so its AABB (Layer mode) or its AABB center (Cell mode) lands in cell. Wrap count per Layout. Keep the grid anchored at the selection's top-left AABB.
- Grids overlay: create a shape layer ("Sahaj Grid ...") with stroke paths; mark guide layer (`layer.guideLayer = true`), lock; remove via name-prefix search. Use `comp.layers.addShape()` then `property("Contents").addProperty("ADBE Vector Shape - Group")`, `Shape()` objects with `vertices` and `closed`. Rule of thirds lines at W/3, 2W/3 etc.; golden ratio at W/phi; flipped/column count are parameters.
- Flip: for each layer, `scale = [-sx, sy]`/etc. around the layer anchor (anchor stays in place; since scale applies around anchor, mirror is about anchor-vertical axis, not about bounds center; to mirror about center first apply Center anchor logic, or compensate the position). Group: reflect each position and center about the group's AABB center: x' = 2cx - x; also flip layer scale X. Diagonal: INFERRED implement as flip X + flip Y (180-degree point reflection of positions) or a transpose; define clearly. Rotation interacts: mirroring a rotated layer horizontally should negate rotation too if the visual is to be an exact mirror image (scaleX *= -1 and rotation = -rotation, due to rotation applying after scale). Without that, a rotated layer's mirror is not true. Do this.

### Undo
- Wrap each tool run in `app.beginUndoGroup("Sahaj: <tool>")` / `app.endUndoGroup()` in try/finally; always close the group on error. Do not nest scripts that open groups from nested evals without balance. One undo step per button click.
- Auto mode (re-run on every parameter change): undo each previous application first (`app.executeCommand(16)` is Undo, fragile) or snapshot original values and restore, then reapply; prefer snapshot-restore.

### Pitfalls
- `selectedLayers` order is by index, not click order.
- Layers with expressions or locked layers: `locked` layers throw on write; skip with message. Shy/hidden layers fine.
- Time: `comp.time` for sourceRectAtTime; layer in/out outside current time: sourceRect still valid for AV layers but text/shape evaluate at time t anyway; layers whose start time puts the time outside range still return a rect.
- sourceRectAtTime on precomp returns comp size even when contents are smaller; on null returns 100x100 (null layers' size is by layer.width; use 100 default).
- Comp size at time t for collapsed transformations or time-remapped precomps: unaffected.
- Adjustment layers: comp-sized rect; usually skip in Align.
- Scale 0 -> singular inverse; guard divide by zero.
- Text layers with box text: sourceRect covers the box; point text covers glyphs.
- Shape layer: extents change when sourceRectAtTime includes stroke; for Align to pixel-edge purposes prefer includeExtents=true (visual) and expose a toggle.
- CEP side: evalScript is async string-based; pass params as JSON.stringify and parse in JSX (JSON polyfill needed in ExtendScript). Return JSON string, never objects.
- Rounding: avoid writing floats like 1e-14; round to 4 decimals to avoid dirty keyframes.
- Layers parented to a null with scale != 100: use full parent chain math; for parent with skew (shape) ignored.
- 3D layers with camera: toComp-style perspective is not available in scripting; align in world space only.

## Open questions
1. Exact semantics of Rotation Lock (see Anchor) and whether the anchor UI is a 9-point grid with edges/corners (pages silent).
2. Reference point of To First / To Last (that layer's center vs anchor vs position).
3. Distribute Auto: ordering by position vs selection order; which gap formula.
4. Align bounds: includeExtents on or off; behaviour when Keyframe Alignment is off and the property is animated.
5. Flip diagonal definition; Group-off behaviour.
6. Grids: full grid list and column-count support (maybe in the unread part of llms-full.txt after offset 100000, or the Motion Studio guide).
7. Modifier-key variants: none documented anywhere; designing Sahaj's own (e.g. Shift = group, Alt = to first) is a free decision.
