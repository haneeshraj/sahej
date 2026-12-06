# Research: Stagger (mtmograph Motion) + Key Clean

Sources
- S1 https://mtmograph.com/products/motion/tools/stagger (fetched OK, thin)
- S2 https://motion-studio.mtmograph.com/ae-extension/tools/stagger (fetched OK; same text as S1)
- S3 https://mtmograph.com/products/motion/tools/key-clean (OK)
- S4 https://motion-studio.mtmograph.com/ae-extension/tools/key-clean (OK, same as S3)
- S5 https://motion-studio.mtmograph.com/llms-full.txt (first 100k of 229k chars read; contains the *Easing Toolbar* keyframe "Stagger" for Resolve-style easing, not the AE Stagger page)
- S6 WebSearch snippets: Lazy 2, Staircase, Stratify, Ease Layers, Keystone 3 (aescripts.com pages returned HTTP 403, so only search-snippet text is available)
- Not reached: Motion Studio full manual/YouTube video for Stagger (page says details live there). The Graph page curve UI is a screenshot only.

Note: mtmograph "Motion 4" docs and "Motion Studio" docs share the same wording. Motion 4 licences do not work with Motion Studio (S6), so behaviour may differ between them.

## 1. Stagger: what the references say

Purpose (CONFIRMED S1/S2): "Offset layers or keyframes in time"; "full-page workflow designed to help you stagger both layers and keyframes".
Two pages: Interval and Graph.

### Interval page
| Control | Values / effect | Status |
|---|---|---|
| Type | Layer = stagger individual layers; Keyframe = stagger keyframes across or within layers | CONFIRMED S1 |
| Mode | In-point = interval calculated from layer in-points. Out-point = interval becomes *overlap*; stagger calculated from out-points and how much layers overlap | CONFIRMED S1 |
| Direction | Ascending / Descending | CONFIRMED S1 (meaning of each is INFERRED: Ascending = first in order starts earliest) |
| Alignment | CTI = starts at current-time indicator; Layer = starts at in-point of the first layer in the sequence | CONFIRMED S1 |
| Start Index | Top = begin with topmost layer; Bottom = begin with bottom layer | CONFIRMED S1 |
| Interval / Overlap | Interval = frames or seconds between items; Overlap = how much layers overlap. Field shown depends on Mode | CONFIRMED S1 (field swap by Mode is INFERRED from the Mode text) |
| Grouping | "Staggers layers in groups." Nothing more | CONFIRMED (existence); semantics INFERRED |
| Randomize | "Randomly stagger the selected layers." | CONFIRMED; seed NOT mentioned |

### Graph page
Lists only: Type, Alignment, Grouping, Duration Type (S1).
- Duration Type Custom: enables Duration (time span over which the graph staggers). CONFIRMED.
- Duration Type Work Area: spans the stagger across the comp work area; disables Duration and Alignment because it aligns to the work area. CONFIRMED.
- The Graph page does NOT list Mode, Direction, Start Index, Interval/Overlap or Randomize. CONFIRMED (absence). The curve itself is undocumented in text.

### Verdict on our spec items
| Our spec item | Verdict |
|---|---|
| Type Layer/Keyframe | CONFIRMED |
| Mode In-point/Out-point with overlap | CONFIRMED |
| Direction Asc/Desc | CONFIRMED |
| Alignment CTI/Layer | CONFIRMED |
| Start Index Top/Bottom | CONFIRMED |
| Interval frames or seconds / Overlap | CONFIRMED (unit toggle itself not stated beyond "frames or seconds") |
| Grouping in groups of N | PARTIAL: "N" not stated (INFERRED) |
| Randomize with repeatable seed | Randomize CONFIRMED; seed is ADDED by us (not in refs; Stratify "Force Range" gives unique offsets, S6) |
| Graph page curve | PARTIAL: only Duration Type documented; curve axes/presets not documented |
| Duration Custom / Work Area | CONFIRMED, exactly as written |
| Modifier keys, defaults, presets | NOT documented in S1-S4; none confirmed |

Contradictions: none found. Additions: Grouping and Type also appear on the Graph page; Graph page has no Mode/Direction/Start Index/Randomize.

### Related reference (S5, Easing Toolbar "Stagger", different tool)
- CONFIRMED S5: adds incremental delay to each successive *selected keyframe*; stagger 4f with 3 keys: first stays, second +4f, third +8f. Negative values stagger in reverse. "Like Offset, Stagger won't overlap keys it isn't moving" (does not collide with unmoved keys). Release note: can stagger keyframes between groups within the same layer.

## 2. Graph/curve distribution (not documented by mtmograph; model from similar tools)
- CONFIRMED S6 (Lazy 2): layers/keyframes offset "along user defined bezier curves"; curve library with presets plus save/edit; Distribute either at playhead or at first layer/keyframe (maps to our CTI/Layer alignment); dev said keyframe distribution only works within one layer; layer moves are slow due to a careful method.
- CONFIRMED S6 (Staircase): easing option turns the stagger field into "Ease duration" = maximum duration for easing layers or blocks; layers can be split into blocks by size or label colour; Shift-click randomizes forwards/backwards up to the max value.
- CONFIRMED S6 (Ease Layers): spacing even or along an easing curve so delays speed up or slow down.
- INFERRED model (recommended for Sahaj):
  - X axis = normalised time 0..1 across the Duration (Custom) or the work area (Work Area). Y axis = normalised item position/index 0..1 (curve maps "order fraction -> time fraction" or its inverse).
  - For N items (or N groups) at index i, fraction f = i/(N-1) (N=1 -> 0). Start offset = base + T * curve(f), where curve is a monotone bezier (cubic-bezier(x1,y1,x2,y2) with endpoints (0,0),(1,1)). Linear curve = even spacing (equals Interval stagger with interval = T/(N-1)). Ease-in curve = delays start small then grow (items bunch at start); ease-out = opposite. Whether the curve is time->index or index->time is the key ambiguity: index->time (offset = T*curve(f)) is simpler and invertible-free, and monotonic curves are required. Allow overshoot curves only if you accept negative/over-range offsets.
  - Base: CTI = comp.time; Layer = in-point of first layer in sequence (earliest in-point of selection); Work Area = comp.workAreaStart with T = workAreaDuration (alignment ignored).
  - Presets to ship: Linear, Ease In, Ease Out, Ease In-Out, Sharp-in, Sharp-out, Overshoot-less S-curves (all monotonic).
  - Grouping with graph: map group index, items in a group share the offset.
  - Keyframe type: map keyframe index within selection the same way; the first keyframe is the anchor.

## 3. Key Clean

Purpose CONFIRMED S3/S4: "Remove redundant keyframes on selected layer(s)"; removes keys that don't contribute to the animation; simplifies large key sets on any property; especially useful after motion tracking or other automated keyframing.
| Item | Detail | Status |
|---|---|---|
| Workflow | 1 select properties with keyframes, 2 set Tolerance, 3 run, 4 redundant keys removed automatically | CONFIRMED |
| Tolerance | Slider 0..10, step 0.1, markers Exact 0, Low 3, Medium 6, High 10 | CONFIRMED |
| Exact (0) | Only exact duplicates removed | CONFIRMED |
| Higher | Also removes keys "within the tolerance of each other" | CONFIRMED |
| Units | Transform properties: pixels on screen; other properties: property's own units | CONFIRMED |
| Default tolerance, modifier keys, undo, algorithm, expressions, single-key cases | Not stated | NOT DOCUMENTED |
| Selection scope | Text says "selected layers" but steps say "selected properties" | AMBIGUOUS; INFERRED: selected properties if any, else all animated properties of selected layers |

Related tools listed (S3): Re-Key, Key Assist, Clone, Blend, Stagger, Separate.

INFERRED algorithm: (1) drop key k if value equals prev and next (hold plateau) within tolerance; (2) better: Ramer-Douglas-Peucker style simplification on sampled values, reconstructing from remaining keys with their interpolation; keep first and last key; never remove a key whose interpolation type is HOLD if neighbours differ; for spatial props measure distance in comp pixels (transform scale/layer pixel conversion for position; for 3D use length); for multi-dimension values use Euclidean distance; tolerance slider can map linearly to pixels (e.g. 0..10 px) or nonlinear (INFERRED).

## 4. Implementation notes for After Effects ExtendScript

Selection
- `comp.selectedLayers` (array, in selection order unspecified; sort by `layer.index` for Top/Bottom). Start Index Top = ascending `index`; Bottom = descending.
- Selected keyframes: `comp.selectedProperties` returns properties; filter with `prop.propertyType === PropertyType.PROPERTY` and `prop.selectedKeys` (array of 1-based indices, may be empty). Selection of properties includes only properties that are themselves selected; group props appear too, skip them. Keys indexes shift when you add/remove keys; capture data first.
- Layer in/out: `layer.inPoint`, `layer.outPoint`, `layer.startTime`, `layer.stretch` (percent). Moving a layer in time: set `layer.startTime += delta` (shifts in/out/keys/content together). Do NOT set `inPoint` to move (it trims). Time-remapped or stretched layers: startTime delta is still comp-time correct for the layer's start; inPoint = startTime + trimmed offset (stretch-scaled), so use deltas not absolute assignment. Out-point mode: delta = target outPoint - layer.outPoint (layer i out = prevOut - overlap? choose: out_i = out_{i-1} + (len_prev? ) ; define as `newIn_i = outPoint_{i-1}' - overlap`) and shift via startTime.
- Interval mode: `newIn_i = base + i*interval` (INFERRED). Preserves each layer's duration. Randomize: shuffle the order (Fisher-Yates with a seeded PRNG such as mulberry32; ExtendScript has no seedable Math.random, so implement own) and/or jitter within range.
- Grouping: `groupIdx = Math.floor(i / N)`; offsets per group, all members share it. Alternative grouping by label colour (Staircase does this).
- Units: store interval as frames; seconds = frames * comp.frameDuration. Round final times with `Math.round(t / fd) * fd` (or `comp.frameDuration` snapping) to avoid sub-frame offsets; `app.project.timeDisplayType` is irrelevant for scripting. Floating point: compare with epsilon `fd/2`.
- Work Area: `comp.workAreaStart`, `comp.workAreaDuration`.
- CTI: `comp.time`.

Moving keyframes safely
- No API moves a key. Per property: read all selected keys first: `keyTime`, `keyValue`, `keyInInterpolationType/OutInterpolationType`, `keyInTemporalEase(k)`, `keyOutTemporalEase(k)` (arrays of KeyframeEase; length = dimensions when `isSeparate`/ dimensionsSeparated rules apply, else 1 for spatial... use value from get), `keyTemporalContinuous`, `keyTemporalAutoBezier`, `keySpatialContinuous`, `keySpatialAutoBezier`, `keyInSpatialTangent`, `keyOutSpatialTangent` (only if `prop.isSpatial`), `keyRoving` (only if spatial and not first/last), `keyLabel`? (not available; skip).
- Then `removeKey` from highest index to lowest, `setValueAtTime(newT, value)` for each (`setValuesAtTimes` for batches), then re-apply interpolation: `setInterpolationTypeAtKey(idx, in, out)` BEFORE `setTemporalEaseAtKey` (setting types after resets ease), then `setTemporalEaseAtKey(idx, [in], [out])`, `setSpatialTangentsAtKey`, `setTemporalContinuousAtKey`, `setTemporalAutoBezierAtKey`, `setSpatialContinuousAtKey`, `setSpatialAutoBezierAtKey`, `setRovingAtKey` last. Re-find index with `prop.nearestKeyIndex(newT)` (verify `keyTime` ~ newT).
- Collision: if the new time lands on an existing (unmoved) key, setValueAtTime overwrites it. Process in direction of movement or detect/skip (mtmograph's easing Stagger "won't overlap keys it isn't moving", S5). Safer: remove all moving keys first, then re-add.
- Expression-driven or non-keyframed props: `prop.numKeys === 0` skip. Layer-level Keyframe type across layers: compute stagger per layer-ordered group, delta applied to every selected key of that layer; within-layer: delta per key index order.
- Selected keys after the operation: reselect via `prop.setSelectedAtKey(idx, true)` so repeated runs work.
- Keys moved outside layer bounds are retained by AE; negative times allowed.

Key Clean specifics
- Iterate `prop.numKeys` backwards; `prop.keyValue(k)`. Skip props where `prop.canVaryOverTime` false or `prop.propertyValueType` is `NO_VALUE`, `CUSTOM_VALUE`, `MARKER`, `LAYER_INDEX`, `MASK_INDEX`. TEXT_DOCUMENT keys: skip.
- For pixel tolerance on Position: values are in layer/comp pixels; for Scale/other transform use property units converted (INFERRED: S says "pixels on screen" for transform, so for Scale convert via layer size).
- Preserve first/last key; remove only if interpolation reconstruction (use `prop.valueAtTime(t,false)` before deletion to build the reference curve, compare after) stays within tolerance; recheck after each removal or do a single-pass RDP then verify.

General
- Undo: wrap each run in `app.beginUndoGroup("Sahaj: Stagger")` ... `app.endUndoGroup()`; always call endUndoGroup in finally. One group per user action.
- Performance: `app.beginSuppressDialogs`? (not needed). Keep preview off by minimizing property access; batch keys; avoid `comp.time` changes.
- Locked layers: skip or unlock temporarily (`layer.locked`); shy/guide irrelevant. Nested precomps: selection is of the active comp only (`app.project.activeItem` must be CompItem).
- Parenting does not affect timing; layers linked via time remap/expressions may break, warn.
- CEP: call via `evalScript`; pass settings as JSON string (include JSON polyfill in ExtendScript); return result string.

## 5. Open questions
1. Exact semantic of the graph curve (axes, index vs time mapping), presets, handle controls: not in text docs; check Motion Studio manual/YouTube or test the trial.
2. Out-point mode formula: does overlap measure end of previous layer minus start of next (INFERRED) and does it keep layer duration?
3. Grouping size field and whether Randomize has a seed; defaults and modifier keys for all tools.
4. Key Clean: default tolerance, selection scope, algorithm, non-transform unit handling.
