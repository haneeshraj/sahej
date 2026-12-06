# Reference research: Project / Comp / Timeline tools (mtmograph Motion Studio, AE)

Sources (S#): S1 `mtmograph.com/products/motion/tools/<tool>` (marketing pages, thin); S2 `motion-studio.mtmograph.com/ae-extension/tools/<tool>` (manual pages, equally thin; `crop-to-layer` 404s, `crop-to-layer-new.md` works); S3 `motion-studio.mtmograph.com/llms-full.txt` (full docs corpus, 229k chars, read 0-229k); S4 WebSearch.
Tags: CONFIRMED (source) / INFERRED (my reasoning, not from the tools' docs). **No tool documents modifier-key variants, defaults (except noted), or undo behaviour.** Everything not listed below is unknown, not "none".

Pricing context: Motion Studio $11/mo, 100+ tools, 7-day trial (S1). Tools can be added to "Motion Mini" for quick access (S1/S2).

---
## 1. Sort (project organiser)
**Purpose** CONFIRMED (S1): sorts an entire AE project's items into folders. Presets for folder structure, savable for reuse.
| Option (AE) | Effect | Src |
|---|---|---|
| Compositions / Audio / Video / Images | Destination folder name per item type | CONFIRMED S1 |
| AI & PSD | Folder for Illustrator + Photoshop footage | CONFIRMED S1 |
| Nulls & Solids | Folder for null/solid items (page says "layers"; really solid footage items) | CONFIRMED S1 (wording) |
| Missing | Folder for footage with missing source | CONFIRMED S1 |
| Old | Folder that receives folders that no longer contain items | CONFIRMED S1 |
| Remove old Folders | Deletes the empty folders inside Old after sort | CONFIRMED S1 |
| Remove Unused | Removes unused footage | CONFIRMED S1 |
| Ignored Files/Folders | Comma-separated; case-insensitive; whole-name match; `*` wildcard (`render*`); items inside an ignored folder stay put; an ignored item itself moves to project root (or the selected folder) | CONFIRMED S1 |
| Sort only selected folder | Only sorts files in currently selected project folder | CONFIRMED S1 |
| Keep label colors | On: labels untouched. Off: Sort applies its own label colour to items/folders it moves or creates | CONFIRMED S1 |
- Any folder name may contain `/` for nesting (`root/sub1/sub2`) CONFIRMED S1, S3 (What's New).
- Premiere variant: Sequences instead of Compositions; single ignore name; Undo button (workaround, API lacks undo groups). CONFIRMED S1.
- Not stated: default folder names, defaults of toggles, sort order inside folders, whether comps nested in comps go to Compositions, handling of folder-type items already in place. INFERRED: items sorted by type only; names untouched.

## 2. Rename (layers)
CONFIRMED (S1): batch-renames **selected layers** from a tag pattern, or Find & Replace. Select layers in the order to number; choose mode (Rename | Find & Replace); enter pattern or find/replace; preview shows **first layer's** new name only; run. Default pattern `[name]-[index]`. Patterns savable as presets. A "major update" is mentioned for Oct 2026 (S3) with no detail.
| Tag | Result (CONFIRMED S1) |
|---|---|
| `[name]` | current layer name |
| `[index]` | selection order 1,2,3 |
| `[index:2]` | zero-pad to 2 digits (01) |
| `[index=0]` | start at 0 |
| `[index<]` | reverse (3,2,1) |
| `[index#]` | timeline order, top to bottom (otherwise selection order) |
| `[index:2=0<]` | modifiers combine -> 02,01,00 |
| `[text]` | text layer's content |
| `[source]` | source comp/footage name |
| `[comp]` | containing comp name |
| `[parent]` | parent layer name |
| `[upper]` `[lower]` `[title]` | layer name upper / lower / Title Case |
Unknown: Find&Replace case/all-occurrences/regex; behaviour of `[text]` on non-text layers, `[parent]` with no parent (INFERRED: empty string); selection-order retrieval (AE's `comp.selectedLayers` is in layer-index order, not click order - see pitfalls).

## 3. Reverse
CONFIRMED (S1,S2,S3): reverses the **order of selected layers** in the composition. No options. Does not say how timing/keyframes/parenting handled. INFERRED: it is a stacking-order reversal only (layer indices among the selected slots), not time/keyframe reversal. (The separate DaVinci Resolve "Reverse" in S3 flips keyframe time order; unrelated to AE.)

## 4. Grab
CONFIRMED (S1,S3): selects the same property type across any number of layers. Workflow: select target layers; on one of them select properties; run Grab -> same properties selected on all selected layers. Pitched for many layers / deeply nested properties. Unknown: matching key (INFERRED: by `propertyPath`/matchName chain, effects by matchName or index), missing-property behaviour (INFERRED: skip). Note S3 phrasing "selects all layers that share the same property type" is looser; S1 is more precise. (S3's "Grab Selected" in Font Library is unrelated.)

## 5. Trash
CONFIRMED (S1,S2): "Remove unwanted effects and linked expressions" - setup: select layers, run. S3: "removes unwanted effects and linked expressions from selected layers". Page setup mentions only expressions; no options, no safety/confirm rules documented. INFERRED: a dialog/toggles choosing effects vs expressions is likely; a sane clone should confirm destructive action, scope to selected layers, and be one undo group. Unknown whether "linked" means expressions linking to other layers/props (INFERRED: yes, e.g. pick-whipped) or all expressions.

## 6. Composition
CONFIRMED (S1,S2): utility for quickly creating/managing comps with preset sizes and settings; edits **aspect ratio, duration, FPS** of the comp. Open, choose/input settings. S3: "Resize comp to layer(s)" is listed under Composition (Day 3 workflow) - i.e. Crop to Layer lineage. The Align tool's Composition mode (S3): aligns layers to comp edges/centre; Group option (selection as one block), Keyframe Alignment (adds key at CTI), Ignore Text Animators (ignore text animator offsets in bounds) - CONFIRMED S3, separate tool.
Unknown: preset list, whether it creates new or edits current (S2 says current; S1 says creating AND managing), what happens to layers on size change (INFERRED: either leave anchored, or offset/scale - Sahaj must choose; see impl).

## 7. Crop to Layer ("New!" in S2/S3)
CONFIRMED (S1, S2 crop-to-layer-new.md, S3): resizes the comp to the combined bounds of selected layer(s). Select 1+ layers, run. Dated Oct 2025 as a new tool (S3/S4: "Trim Comp to Layers" naming in changelog snippet is likely a mislabel; INFERRED). No options, modifier keys, defaults. INFERRED: bounds = union of visual bounds (incl. masks/effects/transforms) at the current time; layers shifted so content lands at 0,0 and stays visually in place; undoable.

## 8. Decomp (New!)
CONFIRMED (S2, S3): reverses pre-compositions - flattens precomps back into layers of the active comp, or across the whole project.
| Option | Effect (CONFIRMED) |
|---|---|
| Scope | selected composition only, or all instances of the selected comp across the project |
| Transforms | precomp layer's position, scale, rotation, opacity applied to extracted layers |
| Effects | precomp layer's effects re-created on each extracted child layer incl. values, keyframes, expressions |
| Delete Precomp | removes the source comp item from project once all instances are decomped |
Unknown: defaults, handling of time remap/stretch/start time offset, masks, blend modes, track mattes, 3D, parenting, collapse transformations, nested adjustment layers. All below under INFERRED needs.

## 9. Copy Comp
CONFIRMED (S1, S3): duplicates a comp and its entire hierarchy; cloned expressions can be repointed at the copies. Flow: select comp in Project panel -> open tool -> options -> **Run Copy Comp**.
| Option | Effect | Default |
|---|---|---|
| Prefix | text before original name | empty (CONFIRMED) |
| Suffix | text after name | `_copy` (CONFIRMED) |
| Folder Name | project folder to hold all clones | not stated |
| Updated cloned expressions | on: expressions in duplicates rewritten to reference the new cloned layers/comps; off: keep pointing at source | not stated |
| Open top-level cloned Comp | opens new top-level comp in Timeline + Comp panels | not stated |
| Swap Selected Pre-Comp Layers | each selected precomp layer gets its own copy and is swapped in place (added Nov 2026 per S3 "Swap in-place pre-comps") | not stated |
Not stated: whether footage is duplicated (INFERRED: no, footage shared), whether shared nested comps are cloned once (INFERRED: must be, one clone per source), naming of nested clones (INFERRED: same prefix/suffix).

## 10. Timeline
CONFIRMED (S1,S2): "scrub and edit the comp and work area"; quick access to common timeline functions and shortcuts inside the panel; user "enters timeline settings". No controls listed. S3 (Day 3 workflows) CONFIRMED: manage Work Area and preview with a new scrub method; **Frame Snap** = jump a custom number of frames through the timeline; Work Area handles can be dragged using the custom Frame Snap value.
Related CONFIRMED (S3): **Trim to Keys** - trims selected layers to first/last keyframes; options In Point (trim in to first key), Out Point (trim out to last key). S2 `tools/trim` is a different tool (adds Trim Path).
INFERRED likely functions: set work area to selection/layers, trim comp to work area, step by N frames, jump to layer in/out. Mark as Sahaj design decisions, not facts.

---
## Modifier-key variants
None documented for any of the ten tools (S1-S3). Sahaj can define its own (e.g. Alt = alt scope) but that is design, not reference.

---
# Implementation notes for After Effects ExtendScript (INFERRED design; API facts from AE scripting guide knowledge)

## General
- Wrap every action in `app.beginUndoGroup("Sahaj: X") ... app.endUndoGroup()`; always end in `finally`. Do not nest groups from CEP calls.
- Selection: `app.project.activeItem` (check `instanceof CompItem`), `comp.selectedLayers` (returns **layer-index order**, not click order), `comp.selectedProperties`, `app.project.selection` (Project panel items, array of Item). `layer.selected = true/false`, `prop.selected = true`.
- Preserve selection: store layer indices, restore after.
- Never rely on object identity across steps after layer moves; hold `layer.index` or `layer.id`(AE 22+ not guaranteed in ES) - re-fetch by index.
- Locked layers: `layer.locked` blocks moveTo/remove; temporarily unlock and restore. Shy/hidden layers still in `comp.layers`.
- CEP -> JSX: pass args as JSON string; return `JSON.stringify` (ES3, no native JSON: include json2).

## Sort
- Iterate `app.project.numItems` (1-based). Classify: `CompItem`; `FolderItem`; `FootageItem` with `mainSource instanceof SolidSource` (solid; null objects are layers over a solid source) / `FileSource` (`file.name` extension -> ai/psd vs image via `mainSource.isStill`, video/audio via `item.hasVideo/hasAudio` and `mainSource.isStill`) ; missing via `mainSource.missingFootagePath`/`footage.footageMissing` (property `footageMissing` on FootageItem).
- Folders: find/create by path, split on `/`, create via `app.project.items.addFolder(name)` and `folder.parentFolder = parent`. Move item: `item.parentFolder = folder`.
- Ignore rules: convert glob to RegExp (escape, `*` -> `.*`, anchor `^$`, case-insens). Do not recurse into ignored folders.
- Unused: `item.usedIn.length === 0` (CompItem/FootageItem.usedIn); remove with `item.remove()` after the loop (iterate backwards). Only footage, not comps.
- Old folders: after moving, folders with `numItems === 0` -> move to Old (or `remove()` if option). Iterate repeatedly (bottom-up) since parents become empty.
- Label colours: `item.label = n` (0-16).
- Selected-folder scope: `app.project.selection[0] instanceof FolderItem`; limit to its descendants.
- Pitfall: moving while iterating changes nothing about indices (`parentFolder` does not reorder `project.item(i)` indices globally in most versions, but snapshot to an array first to be safe). Removing items shifts indices.

## Rename
- Parse tags with regex `\[(\w+)((?::\d+|=-?\d+|<|#)*)\]` ; parse modifiers individually.
- Order: layers sorted by selection order is not available -> use `comp.selectedLayers` (index order) and treat `[index]` as that; document limitation, or capture order via the panel (user clicks) - not possible in ES. `[index#]` = layer.index order (same thing in practice).
- `[text]`: `layer.property("Source Text").value.text` (guard `instanceof TextLayer`). `[source]`: `layer.source ? layer.source.name : ""`. `[comp]`: `layer.containingComp.name`. `[parent]`: `layer.parent ? layer.parent.name : ""`.
- Setting `layer.name` empty string reverts to source name (AE behaviour) - guard: do not set empty.
- Find&Replace: `String.split(find).join(rep)` for literal-all; optional case-insensitive via RegExp with escaped input.
- Rename of footage/comps in Project panel: same via `item.name`.
- Pitfall: renaming layers breaks expressions that reference by name (`thisComp.layer("old")`) - offer scan/rewrite of expressions in comp (replace exact `layer("old")` strings) as option.

## Reverse
- Collect selected layers sorted by index. Slots = their indices. Move in a way that avoids index shifting: build target order = reversed list, then for k in slot order: `layer.moveBefore(comp.layer(slotIndex))`-style is fragile; simplest robust algorithm: for i from 0..n-1, take `reversed[i]` and `moveTo(slots[i])` processed in ascending slot order (each moveTo to an index in a set of slots; non-selected layers keep relative order because moves only swap among slot positions - verify with temporary marker layer or do two-phase: move all selected to top by `moveToBeginning` in reverse order, then place). Test with non-contiguous selections.
- If user wants time reversal (not in reference): `layer.stretch = -stretch` + startTime recompute; keyframe reversal needs `setValueAtKey` loops. Out of reference scope.
- Pitfalls: locked layers; layers parented keep parent after move; moving does not alter expressions referencing by name but index-based `thisComp.layer(3)` breaks.

## Grab
- Source properties: `layer.selectedProperties` of the active (first selected) layer; for each, compute path of matchNames up to the layer (`prop.propertyGroup(k)` loop, `prop.matchName`; for indexed groups like effects/masks use `propertyIndex` or the group `name`).
- For each other selected layer: walk `layer.property(matchName)` chain (`propertyGroup.property(matchName or index)`); if found and `canSetExpression`/valid, set `prop.selected = true`. Deselect layers' own selection? Properties selected on a layer require the layer be selected; keep layers selected.
- Pitfall: setting `.selected` on a property deselects others in some versions when layer selection changes; apply properties after all layers selected. Effects: match by `matchName` of effect plus occurrence index; mask by index.

## Trash
- Layer loop; recurse via `propertyGroup` tree: `prop.numProperties`, `prop.propertyType === PropertyType.PROPERTY`; `prop.expressionEnabled`/`prop.expression !== ""`, set `prop.expression = ""` (needs `prop.canSetExpression`).
- Effects: `layer.property("ADBE Effect Parade")`, remove from last to first: `.property(i).remove()`.
- "Linked": detect with regex for `thisComp.layer(`, `.effect(`, `comp(`, `thisProperty` pick-whip patterns; offer option "all expressions" vs "linked only". Consider converting expression to keyframes (`prop.selected`+ menu command) before delete - no clean API; alternative: `layer.sourceRectAtTime` no. Use `prop.valueAtTime` sampling only if user asks to bake.
- Safety (design): dialog confirm with count, selected layers only, single undo group, skip locked layers unless override.
- Pitfall: removing an effect shifts indices and breaks expressions referencing `effect(n)`; iterate backwards.

## Composition (aspect ratio, duration, fps)
- `comp.width/height/duration/frameRate/pixelAspect`. Read-write. Setting `comp.duration` does not move layers; layers past end are simply beyond. `comp.frameRate` change retimes nothing (keyframes stay at same seconds, snap to nearest frame).
- Aspect ratio change = set width/height; to keep content centered compute dx=(newW-oldW)/2, dy=(newH-oldH)/2 and shift every **un-parented** layer's Position by (dx,dy) (parented children follow). 3D layers: shift x,y only. Layers with separated dimensions: shift X/Y Position properties. Layers with position keyframes: shift all keys (`prop.setValueAtKey` loop or use a temporary null parent, see Crop). Cameras: position and pointOfInterest.
- Better, robust approach: create null, parent all unparented layers to it (preserve with `layer.parent = null` order), move null, then unparent-and-restore. In ES `layer.parent = nullLayer` keeps the layer's visual transform only when set via UI; in ES setting `parent` changes position relative values - jump-cut. Use `layer.setParentWithJump(null_)`? (`setParentWithJump(newParent)` exists - preserves position). Then delete null: children revert via `setParentWithJump(null)`. Verify per version.
- Presets: table of {w,h,fps,duration}; aspect-ratio lock -> compute the other dimension, round to even.
- Pitfalls: shape/solid layers don't scale with comp (layers keep pixel size); precomp layers that "Preserve resolution" etc.; expressions with hard-coded `[960,540]`; `comp.displayStartTime`, `comp.workAreaDuration` after duration change (clamp work area: `workAreaStart+workAreaDuration <= duration`).

## Crop to Layer
- Bounds per layer: `layer.sourceRectAtTime(time, includeExtents)` -> `{top,left,width,height}` in layer space (no transform). Map corners through layer transform: need anchor, position, scale, rotation (2D), parent chain. For arbitrary transform, compute the 4 corners -> comp space with own matrix: `p = pos + R(rot) * S(scale) * (corner - anchor)` ; recurse through parent (apply parent's matrix after). Union all corners -> bounding box. 3D layers/cameras: ignore or use `toComp` expression workaround (`layer.property("Position").expression="toComp([x,y])"` evaluate via `valueAtTime` - can sample with a temporary expression on a helper null; slow but exact and handles parents/3D/camera; **remove expression afterwards**).
- Effects/masks/strokes: `sourceRectAtTime` includes strokes and (with `includeExtents=true`) text paragraph extents; does NOT include effects that expand (glow, drop shadow) or masks' feather. Masks: bounded by layer rect for non-shape layers (masks can crop smaller; INFERRED reference crops to layer bounds).
- Apply: new size = ceil(bounds) (even integers recommended); `dx=-left, dy=-top`; set `comp.width/height`; shift all unparented layers by (dx,dy) (same technique as Composition section); cameras too; shift keyframes. 
- Pitfall: after comp size change layers anchored to old centre; collapse/precomp layers within other comps using this comp will rescale unless comp used as precomp - warn. Time-dependent bounds: sample at `comp.time` (INFERRED); optionally union over layer lifespan.

## Decomp (un-precompose)
Algorithm per precomp layer P (a layer with `source instanceof CompItem`) in parent comp C, child comp S:
1. Duplicate child layers into C: iterate `S.layers` from bottom to top; `S.layer(i).copyToComp(C)` (copies to top, preserves transform, effects, expressions, masks, keyframes; **expressions that reference other layers by name stay as names, resolved against new comp (`thisComp`)**). Gather new layers in array; order: copyToComp inserts at top of C; place with `moveAfter(P)` / `moveBefore(P)` to put above P keeping order (copy bottom-up so final order matches).
2. Timing: new layer `startTime` = child.startTime + P.startTime (account `P.stretch`: `P.startTime + (child.startTime + ...)*P.stretch/100` and `inPoint/outPoint` clipped to P's in/out and source duration) ; set `inPoint/outPoint = max/min` with P's span and `S`'s own. `copyToComp` places at original times; so shift: `new.startTime += P.startTime - S.displayStartTime-ish` (INFERRED: plus offset for `P.inPoint - (startTime)`). Time remap on P (`P.timeRemapEnabled`): reference undocumented; either refuse or bake via sampling.
3. Transform: precomp layer's transform applies to children. Cleanest exact method: parent every un-parented copied layer to a temporary **null created with P's transform** (copy P's anchor/position/scale/rotation/opacity incl. keyframes/expressions via `copyToComp`-free approach: `P.duplicate()` then strip the source? Not possible. Alternative: create null `N = C.layers.addNull()`, `N.transform` properties set by copying each (value+keys+expression) from P). Opacity cannot be inherited via parenting: multiply: opacity_child * opacity_P/100 (if P opacity animated, set keyframes at the union of key times or expression `value*thisComp.layer("N").transform.opacity/100`). Reference only states position/scale/rotation/opacity preserved CONFIRMED.
   - Lower-risk implemented option: keep a null named e.g. `Decomp: <P.name>` holding the transform, parent children to it; optional "bake" later.
   - Anchor note: precomp content origin is comp S's origin; P anchor default = centre of S; N anchor/position copied directly -> maps child comp coords exactly as AE does, with N at P's position... works since null has same anchor/position/scale/rotation values.
4. Effects: effects on P apply to the flattened result of S - they cannot be applied to each child exactly (non-linear effects). Reference CONFIRMED: re-create on each child. Implement: `P.property("ADBE Effect Parade")` each effect -> `child.property("ADBE Effect Parade").addProperty(matchName)` then copy values/keys/expressions per property recursively (`setValue`, `setValueAtKey`, `setTemporalEaseAtKey`, `setSpatialTangentsAtKey`, `setInterpolationTypeAtKey`, expression). Alternative: copy effects via `copyToComp`-style not exposed; no `layer.copyEffects`. Pitfall: effect copy requires matching enabled state and param order; effect referencing Layer params must be remapped.
5. Blend modes/matte: P's blend mode applies to composite; children inside S had own modes: if P mode != Normal, warn (cannot flatten exactly). Track matte on P: apply to children (INFERRED) or skip with warning. Adjustment layers inside S affect only S content: after flatten they affect layers below P too -> warn/avoid (INFERRED).
6. Parenting: child layers parented within S: preserved by copyToComp? `copyToComp` retains parenting among copied layers only if copied together in one call? copyToComp copies a single layer; parent links to layers in the source comp are broken. Rebuild: map old index -> new layer, then `new.parent = map[old.parent]` using `setParentWithJump` or direct assignment (assigning `parent` when both layers pre-positioned keeps local values - for copy, set parent **before** applying transform shifts or assign directly since values are in parent space).
7. Expressions referencing `thisComp.layer("name")`: names identical in C may collide with existing layers -> rename with unique suffix and rewrite expression strings; also `comp("S")`. Copy Comp's expression repoint solves identical need.
8. Mattes: `layer.trackMatteType` (setter in AE 23+ is `setTrackMatte(layer, type)`; older: `trackMatteType` readonly+ `hasTrackMatte`); copy using `setTrackMatte`. Matte layer must be placed immediately above matte consumer (pre-23); in AE 23+ `layer.trackMatteLayer` is supported.
9. 3D, collapse transformations, cameras/lights inside S: cannot be mapped safely - warn/skip.
10. After all instances decomped: if option set and `S.usedIn.length === 0` -> `S.remove()`; then remove P (`P.remove()`) for each processed instance.
- Scope "all instances": `S.usedIn` gives comps using S; loop each comp, find layers with `layer.source === S`.
- Pitfalls: `copyToComp` fails on locked layers (unlock temporarily) and for a layer in the same comp? (copy into a different comp only); markers (`layer.property("Marker")` keys) copied; guide layers; `layer.label`, `comment`; `shy`, `solo`; `autoOrient`; layer styles come with copy. Time-stretch negative/`stretch` combos are error-prone.
- Verify end result by comparing rendered frame (`comp.saveFrameToPng` AE 22+) of before/after in tests.

## Copy Comp (deep duplicate)
- `CompItem.duplicate()` duplicates only the top comp; nested precomp layers still reference the originals. Deep algorithm:
  1. Recurse: `clone(comp, map)`: if `map[comp.id]` exists return it; `c = comp.duplicate(); c.name = prefix + base + suffix; c.parentFolder = targetFolder; map[comp.id]=c;` then for each layer in `c.layers` with `source instanceof CompItem`: `newSrc = clone(layer.source, map); layer.replaceSource(newSrc, false /*fixExpressions*/)`. Use `layer.replaceSource(item, fixExpressions)`; it preserves layer properties/time. Careful with the replaceSource second arg: it updates expressions that reference the old source *name*.
  2. Stable ids: use `comp.id` (property `Item.id`, ES AE CC2015+) to key the map; before AE use project path.
  3. Track visited to handle shared children (one clone each) and cycles (impossible in AE).
  4. Expression repoint (option): after cloning, for every layer property with expression in cloned comps, replace `comp("OldName")` and `thisComp`-agnostic references by regex of old comp names -> new names (names from map; longest names first; match quoted forms `comp("..")`, `comp('..')`, `layer("name")` unaffected as names inside comp unchanged). Names in cloned comps are same as source layer names so `thisComp.layer("x")` auto-works; only cross-comp `comp("Name")` and `footage` references need rewriting. Also `layer.source.name` references. Walk properties recursively and expression-enabled only.
  5. "Swap selected pre-comp layers": for each selected layer in the active comp with comp source: `newSrc = cloneDeep(layer.source)`; `layer.replaceSource(newSrc, false)` (per-layer own copy; create a new clone per selected layer even if the same source).
  6. "Open top-level": `newComp.openInViewer()`.
  7. Footage is not duplicated (`FootageItem` stays shared). Duplicate preserves comp settings, markers, work area, label, and `comp.id` is new; folder: `app.project.items.addFolder(name)` once.
- Naming: avoid name collisions via counter if already exist (not documented).
- Pitfalls: `comp.duplicate()` named "X 2" -> rename after; `replaceSource` fails on layers whose source is a comp that is the layer's own containing comp (cycle) ; Time remap/mask expressions retained; essential graphics/Motion Graphics template properties are not duplicated safely. Duplicating thousands of layers is slow - wrap in single undo group and avoid `app.project.autoFixExpressions` side effects (`app.project.autoFixExpressions(oldText,newText)` exists AE CC+ and can do global rename-fix quickly).

## Timeline (work area / trim)
- Work area: `comp.workAreaStart`, `comp.workAreaDuration` (R/W; clamp to `[0, duration]`). CTI: `comp.time`. Frame snap: step = N / `comp.frameRate`; `comp.time = Math.round(t/ frameDuration)*frameDuration`. `comp.frameDuration` exists.
- Trim comp to work area: no ES method; do manually: `shift = workAreaStart`; for each layer: `startTime -= shift` (keyframes remain relative to layer; layers' `inPoint/outPoint` shift along) then `comp.duration = workAreaDuration; comp.workAreaStart = 0; comp.workAreaDuration = ...`. Preferred: `app.executeCommand(app.findMenuCommandId("Trim Comp to Work Area"))` (locale dependent; command id 2260? verify); fallback manual. Manual shift of layers requires unlocked layers; layers with expressions using `time` are unaffected by shift in `layer.time` they shift visually - warn. Markers on comp: `comp.markerProperty` shift keys.
- Trim comp to layers: `min(inPoint)`, `max(outPoint)` of selected (or all) layers; shift as above; set duration.
- Trim layers to keys (Trim to Keys, CONFIRMED tool): for each selected layer, scan all properties (`numKeys`, `keyTime(1)`, `keyTime(numKeys)`) to get min/max; set `layer.inPoint = min` and/or `layer.outPoint = max` (setting inPoint changes in without moving content; `outPoint` likewise; outside source range is clamped).
- Layer timing: `startTime` moves layer; `inPoint/outPoint` trim; `stretch` percent (negative = reverse). Setting `stretch` rescales around startTime (change in/out), so re-set `inPoint/outPoint` or `startTime` after.
- Pitfalls: precomp layers inside parent comps keep reference to old time range after trimming the child comp (they show different content; AE offsets on trim, ES manual shift does not offset parent-comp precomp layers) - compensate with `startTime += shift` for every layer in `S.usedIn`.

## Cross-cutting pitfalls
- ExtendScript is ES3: no `Array.prototype.map/forEach`, no JSON (include polyfill), `trim()` missing.
- Do not use `app.project.selection` indices after modifications; snapshot.
- Undo groups swallow errors; use try/catch/finally, return `{ok,error}` JSON to the CEP panel.
- Property setters on locked layers throw; effects with missing plug-ins have `matchName` of `ADBE Missing Effect`.
- Keep parenting/mattes/expressions: prefer in-place operations (moveTo, replaceSource, setValue) over delete-recreate; when recreation is unavoidable (Decomp) copy via `copyToComp` first, then rebuild links (parent, trackMatteLayer) by index map.
- Version differences: `Layer.trackMatteLayer`/`setTrackMatte` (AE 23+), `Item.id` (CC 2014+), `comp.saveFrameToPng` (22+).
- Everything flagged INFERRED above should be validated by experiment in AE; none of the reference tools documents these edge cases.
