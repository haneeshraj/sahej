# Easing tools research: Mt. Mograph Motion Studio (Motion 4) as behavioural reference for Sahaj

Scope: behaviour only. Do not copy code, UI, icons or text.
Fetch status (all via WebFetch, 2026-12-06): all 9 URLs returned content. The `/products/motion/tools/*` pages are marketing/guide stubs; several (ease-speed, ease-influence, cubic-ease) are really the Speed Graph, Value Graph, Cubic Graph tools, and copy/paste/next-ease pages are near-identical copies of one "Easing page utility controls" guide. No WebSearch gap-filling was done; items not on the pages are marked INFERRED or NOT SPECIFIED.

Tags: CONFIRMED = stated on the cited page. INFERRED = my deduction or general AE knowledge.
Source keys: [E] mtmograph.com/products/motion/tools/easing, [S] .../ease-speed, [V] .../ease-influence, [C] .../cubic-ease, [CP] .../copy-ease, [P] .../paste-ease, [N] .../next-ease, [L] motion-studio.mtmograph.com/libraries/easings, [K] .../key-clean.

## 1. Product framing

- Motion Studio: 100+ tools, $11/mo, 7-day trial. Easing page for After Effects and Premiere Pro. CONFIRMED [E]
- Easing page has three categories (left icon rail): Influence, Speed, Library. A graph view + preview sits above them. CONFIRMED [E]
- Related easing tools named: Speed Graph, Value Graph (with overshoot), Cubic Graph, Copy Ease, Paste Ease, Next/Previous Ease. CONFIRMED [E]
- Value Graph introduced in Motion v4.3.0. Up to 4.3.0 only influence was handled (graph edits set influence and reset speed to 0). CONFIRMED [S][V]

## 2. Easing page (container) [E]

| Item | Behaviour | Tag |
|---|---|---|
| Category icons (Influence / Speed / Library) | Click opens that panel. Cmd/Ctrl+click shows several panels at once (side by side if window wide). Cmd/Ctrl+click on the last active category hides all panels to maximise the graph; a hover bar restores them. | CONFIRMED [E] |
| Panel state | Saved when leaving Easing page, restored on return. | CONFIRMED [E] |
| Gate | Toggle hiding header and footer nav to free space. | CONFIRMED [CP] |
| Options menu | Keyframe Polling, Tips and Tricks (overlay of shortcuts, contents not shown), Submit Feedback. | CONFIRMED [CP] |
| Keyframe Polling | On: continuously reads selected layers/properties/keys and shows ease curve. Off: a polling icon over the graph does a one-time poll. Default state NOT SPECIFIED. | CONFIRMED [CP] |
| Keyframe Display (left) | Count of selected keys plus type icon (linear, hold, auto-bezier...). Click opens overlay to change selected keys' label colour and interpolation type. | CONFIRMED [CP] |
| Property Display (right) | Name of property shown in graph. For Position becomes a menu with Separate Position (splits into X/Y/(Z) preserving the easing). | CONFIRMED [CP] |
| Prev / Next arrows | Select previous/next keyframe set of the same size as the current selection (1,2,3,4...). Used to walk a timeline. | CONFIRMED [N] |
| Focus > Layers | Solo selected layers. | CONFIRMED [CP] |
| Focus > Keyframes | Solo layers, then set work area to span selected keys; work area follows prev/next; loop-preview possible. | CONFIRMED [CP] |
| Refocus | Reset focus state (un-solo, restore work area). | CONFIRMED [CP]; restore detail INFERRED |

## 3. Influence panel [E]

- Two pills: left = influence OUT of selected key(s), right = influence IN. Middle pill: click applies current values; click-drag adjusts both sliders together. CONFIRMED [E]
- Range implied 0-100 (speed sliders are explicitly "not capped at 0-100", contrast). Influence slider range CONFIRMED only implicitly; AE hard limit 0.1-100 INFERRED.
- Digit inputs: IN, OUT, BOTH text boxes; adjacent field opens a Digit Input panel with slider and fine increment/decrement. Changes show live in graph and preview. CONFIRMED [E]
- Defaults NOT SPECIFIED.

## 4. Speed panel and Speed Graph [E][S]

| Control | Effect | Tag |
|---|---|---|
| Speed IN / Speed OUT sliders | Full width, uncapped at 0-100; can be far higher/lower. | CONFIRMED [E] |
| Big left pill | Click applies values; drag adjusts both together. | CONFIRMED [E] |
| Reset | Sets speed in and out to 0. | CONFIRMED [E] |
| Max | Sets slider min/max; each click cycles 500, 1000, 2000, 5000. | CONFIRMED [E] |
| Speed Graph (draggable) | Shows speed leaving key 1, easing into key 2 (left-to-right). Dragging changes influence; applied to the selected keys on release. | CONFIRMED [S] |
| One key selected | Graph displays but is not accurate at that key. | CONFIRMED [S] |
| Overshoot | Speed curve may go negative (e.g. X Position). | CONFIRMED [S] |
| Easing page vs Home page | Easing page graph uses influence and speed. Home page graph uses only influence and assumes speed 0 (classic <=4.3.0 behaviour). | CONFIRMED [S] |
| Modifier keys on graph | None listed. | CONFIRMED absent [S] |

Speed units not stated; presumably AE units/sec (INFERRED).

## 5. Value Graph ("ease-influence" URL) [V]

- Squares = keyframes; X = time, Y = value; bezier handles on each key. If curve overshoots the graph shows the peak value. CONFIRMED
- Two selected keys: shows value change between them; with >2 selected (same or different properties) only the first two selected are used; curve = ease out of first, into second. CONFIRMED
- One selected key: key centred, neighbour keys greyed on each side if they exist; handles show in/out ease; pre and post curves both drawn. CONFIRMED
- Modifiers on handle drag: Shift = lock speed to 0 (no speed in/out at that key). Cmd = mirror speed (in and out opposite, smoothed; Windows equivalent unstated, Ctrl INFERRED). Shift+Cmd = both. Work in single-key and normal modes. CONFIRMED
- Easing Preview strip above graph: two keys = ease between them; one key = ease into and out of it. CONFIRMED

## 6. Cubic Graph [C]

- Edits easing as CSS-style cubic bezier between the two selected keys. Needs >=2 selected keys; with 1 key shows an error. CONFIRMED
- Curve normalised: first key = (0,0), second = (1,1). When key1 value > key2 the graph looks flipped vs the Value Graph (matches when values increase). CONFIRMED
- Header shows `[x1, y1, x2, y2]`; text box editable directly; a control copies to clipboard. CONFIRMED
- Default handles, modifiers: NOT SPECIFIED.
- On the Easing page the Value Graph/Cubic Graph, when active in Library panel, switch the Add button to save a Cubic Bezier preset. CONFIRMED [E]

## 7. Copy Ease / Paste Ease / Next-Previous Ease [CP][P][N]

All three pages describe the same Easing-page utility row.

- Copy (leftmost bottom button): copies data currently shown: Influence In/Out, Speed In/Out, Cubic Bezier. With Polling on equals the timeline selection; off, may differ. CONFIRMED
- Paste modes (four buttons), applied to selected keys: CONFIRMED

| Mode | Effect |
|---|---|
| Influence | Writes influence, keeps each key's current speed. |
| Speed | Writes speed, keeps each key's current influence. Useful for constant speed regardless of distance. |
| Influence & Speed | Overwrites both. |
| Cubic Bezier | Pastes the curve not raw numbers, so it adapts to different distances/timing. Needs 2+ selected keys. |

- Placement: 1 key selected -> data goes to that key's In and Out. 2+ keys -> Out values to first key, In values to last key, intermediate keys get both In and Out. CONFIRMED
- INFERRED: with 2+ keys and a copied single-key (In/Out pair) source, "Out to first" uses source Out, "In to last" uses source In. Multi-segment cubic paste (3+ keys) probably applies the same bezier to every consecutive pair (unconfirmed).
- Modifier keys: none listed on pages (shortcuts only in Tips and Tricks overlay). CONFIRMED absent.

## 8. Easing library [E][L]

| Aspect | Detail | Tag |
|---|---|---|
| Organisation | Easings grouped in libraries (palettes). Shown in Motion Studio base panel and AE Easing panel. Library blocks reorderable by drag; open panels update immediately. | CONFIRMED [L] |
| Browsing | Arrow icons beside library title cycle libraries; Library icon opens overlay to manage libraries and rename presets. Hover = name tooltip. | CONFIRMED [E][L] |
| Info panel | Selecting an easing in Motion Studio shows name, Cubic Bezier values, Influence Out, Influence In. | CONFIRMED [L] |
| Apply | Click preset in panel applies immediately to selected keys. | CONFIRMED [E] |
| Add | Button saves the current easing into the library. | CONFIRMED [E] |
| Preset types | Speed presets (blue, small speed graph, stores influence+speed) and Cubic Bezier presets (yellow, bezier curve with x1,y1,x2,y2). Libraries can mix both. Cubic presets need exactly two selected keys to add; with one selected you cannot add. | CONFIRMED [E] |
| Export / Import | Library to JSON named after the palette (e.g. client_easings.json); import of Motion Studio exports. | CONFIRMED [L] |
| Delete / copy-paste | Delete library (everywhere) or individual easings; copy/paste easings between libraries. | CONFIRMED [L] |
| Create Mini | Library context-menu item, details on separate Motion Mini page. | CONFIRMED [L] |
| Curve families and names | NOT LISTED on any page. No built-in family list (sine/quad/cubic/expo/back/elastic) found. Favourites and search NOT MENTIONED. Previews: mini graphs on the swatch only (INFERRED from "blue speed graph / yellow bezier curve"). | NOT SPECIFIED |

Suggested Sahaj built-in families (our own design, INFERRED/proposal): standard Penner set expressed as cubic-bezier (sine, quad, cubic, quart, quint, expo, circ, back) x (in, out, in-out); non-bezier families (elastic, bounce) need multi-key baking.

## 9. Key Clean relation to easing [K]

- Key Clean removes redundant keys; tolerance slider 0-10 step 0.1 (Exact 0, Low 3, Medium 6, High 10); transform tolerance in on-screen pixels, others in property units. CONFIRMED
- No easing handling described. Only link: Separate tool "Separate position and keep the easing". Premiere only: Easing page's Clean Keys removes helper keyframes that Motion Studio inserted to fake curves because Premiere's API lacks bezier control. CONFIRMED [E][K]
- Implication: in AE no helper keys needed; Key Clean is relevant only if we ever bake overshoot/elastic with extra keys. INFERRED

## 10. Selection model summary

- Operates on selected keyframes (across selected properties/layers). Graph uses first two selected keys. CONFIRMED [V]
- Premiere: whole property if no keys selected. CONFIRMED [E] (not applicable to AE)
- Hold/linear, first/last key, multi-dimensional, spatial handling: NOT SPECIFIED on pages beyond Position separate. All behaviour below is INFERRED/our design.

## 11. Math and implementation notes for After Effects ExtendScript

### 11.1 AE model of one segment (INFERRED from AE behaviour)
Segment from key A (time tA, value vA) to key B (tB, vB). T = tB - tA (seconds), D = vB - vA.
AE segment curve is a cubic bezier in (time, value) with 4 points:
- P0=(tA,vA), P3=(tB,vB)
- P1 = (tA + Io*T, vA + So*Io*T) where So = speed OUT of A (units/sec), Io = influence_out/100
- P2 = (tB - Ii*T, vB - Si*Ii*T) where Si = speed IN of B, Ii = influence_in/100
Time handle x is limited to [0,1] of the segment (influence 0.1-100%); value handle y is unconstrained, so overshoot IS representable in one segment (handle y beyond 0..1 via speed sign/size). Correction to the brief: AE can do y outside 0..1 for a single segment; what it cannot do is x outside 0..1 (non-monotonic time) or more than one extremum control beyond what two handles give.

### 11.2 CSS cubic-bezier (x1,y1,x2,y2) -> KeyframeEase
Normalised handles: out handle (x1,y1), in handle (x2,y2), endpoints (0,0),(1,1), x in [0,1].
```
influenceOut = x1 * 100                 // percent
influenceIn  = (1 - x2) * 100
speedOut = (y1 / x1) * (D / T)          // units/sec, signed
speedIn  = ((1 - y2) / (1 - x2)) * (D / T)
```
Derivation: P1.y - vA = So*Io*T and P1.y - vA = y1*D, Io = x1 => So = y1*D/(x1*T). Same for in with (1-y2)*D.
- Speed sign convention: AE speedIn is the incoming velocity, same sign as value velocity (positive when value rises). For a plain ease-out (y2=1... slope 0) speedIn = 0.
- Clamp influence to [0.1, 100]. If x1 = 0 (or x2 = 1): slope infinite; clamp x to 0.001 and compute speed from the clamped x (huge speed, AE stores it), or fall back to speed = 0 with influence 0.1 (cleaner, loses the vertical start).
- D = 0 (same value on both keys): speed cannot encode y; set speed 0, influence from x only; warn that curve shape is lost.
- Overshoot: y1<0 gives negative speedOut (starts moving backward); y2>1 gives negative speedIn (arrives from beyond). Both representable per segment, and the property value actually exceeds vB: check AE doesn't clip (it doesn't for non-clamped properties; clamped ones like Opacity 0-100 will clip).
- Reading flipped graph: Mt. Mograph normalises so decreasing values look flipped. Our math above already works for either sign of D because the sign lives in D.

### 11.3 Reverse: AE keys -> cubic-bezier
```
x1 = influenceOutA / 100
y1 = speedOutA * x1 * T / D
x2 = 1 - influenceInB / 100
y2 = 1 - speedInB * (influenceInB/100) * T / D
```
Undefined if D = 0 (show linear/flat and disable cubic readout). Round to 3-4 decimals for display. If either key is not BEZIER interpolation: linear out/in = handle on the straight line (influence 33.33 at slope D/T -> (0.333,0.333) or (0.667,0.667)); hold = not representable as a curve (step), treat as unavailable. Auto-bezier/continuous keys: AE computes ease itself; read keyframeOutTemporalEase anyway but write back converts them to plain bezier.

### 11.4 Dimensions
- ExtendScript: `prop.keyframeOutTemporalEase(i)` returns an array of KeyframeEase objects, length = number of ease dimensions.
- Non-spatial multi-dimensional (Scale 2D/3D, Color 4D?, Anchor-less 2D props with spatial off, separated X/Y): one KeyframeEase per dimension (`prop.value` length), each dimension with its own D_k = vB[k]-vA[k] and its own speed: speed_k = slope * D_k / T. Influence is same for all dims. When some D_k = 0, speed_k = 0.
- Spatial properties (Position, Anchor, Point controls when `prop.isSpatial`): exactly ONE KeyframeEase (speed along the path in units(pixels)/sec) for the segment. D = arc length of the spatial bezier path from A to B, not the straight distance. Compute by numerically integrating the spatial bezier (using `keyframeOutSpatialTangent`/`keyframeInSpatialTangent`) or by sampling `valueAtTime` at ~64 steps and summing; if spatial interpolation is linear, D = |vB - vA| (Euclidean).  Pitfall: the curve's y then means fraction of arc length, not of coordinate change; Mt. Mograph's Separate Position exists to give per-axis control (CONFIRMED [CP]) while preserving easing, which AE's own Separate Dimensions doesn't.
- Separated dimensions: each of X/Y/Z is a separate 1D property (`prop.dimensionsSeparated = true`, then `getSeparationFollower(i)`); treat each as 1D with its own D. Note AE's native separation loses spatial easing; to preserve the look a tool must recompute per-axis speeds: for a straight-line path it is speed*component/length; for curved paths bake or approximate.
- Rotation, Opacity, sliders: 1D, one ease. 3D layer Orientation is non-spatial 3 values: 3 eases.

### 11.5 Speed units
Speed = d(value)/dt in property units per second (pixels/s for Position, % /s for Scale, degrees/s for Rotation). Convention: KeyframeEase(speed, influence) with `influence` in 0.1..100 (throws outside). Note: Time-based `T` must be exact: tB - tA from `keyTime`, not frame-rounded.

### 11.6 Write sequence (ExtendScript)
```
app.beginUndoGroup("Sahaj ease");
// for each selected key pair (i, i+1) on prop:
prop.setInterpolationTypeAtKey(i,   prop.keyInInterpolation(i), KeyframeInterpolationType.BEZIER);
prop.setInterpolationTypeAtKey(i+1, KeyframeInterpolationType.BEZIER, prop.keyOutInterpolation(i+1));
prop.setTemporalContinuousAtKey(i, false);   prop.setTemporalContinuousAtKey(i+1, false);
prop.setTemporalAutoBezierAtKey(i, false);   prop.setTemporalAutoBezierAtKey(i+1, false);
// out of A: keep A's existing in-ease; in of B: keep B's existing out-ease
prop.setTemporalEaseAtKey(i,   inEaseA_existing[], [new KeyframeEase(speedOut, infOut)...]);
prop.setTemporalEaseAtKey(i+1, [new KeyframeEase(speedIn, infIn)...], outEaseB_existing[]);
app.endUndoGroup();
```
- `setTemporalEaseAtKey(keyIndex, inArray[, outArray])`: arrays must have length = ease dimensions (1 for spatial, N otherwise) or it throws. Read existing eases first and rewrite the untouched side unchanged. Setting only the in array is allowed (outArray optional) which gives ease-in-only / ease-out-only variants (our modifier design: Shift = in only, Alt = out only, INFERRED proposal; Mt. Mograph's pages list no such click modifiers).
- Set interpolation to BEZIER on the relevant side before ease; if a side is LINEAR or HOLD, setting ease on it is ignored or throws. Setting ease on a key with temporalAutoBezier true resets those flags in the UI.
- Continuous (`setTemporalContinuousAtKey`) true forces in=out speed at that key; for middle keys mirror (Cmd in Value Graph, CONFIRMED [V]) maps to continuous true with equal speed; Shift (zero speed, CONFIRMED [V]) = speed 0 on that handle.
- Index shifts: keys are 1-based; selection from `prop.selectedKeys` sorted ascending. Process pairs in order; changing eases doesn't move keys, so indices are stable.
- First key: in-ease has no segment; last key: out-ease has none. Write a default KeyframeEase(0, 33.33) there, or leave untouched. For a one-key selection use neighbouring keys (Value Graph shows greyed neighbours, CONFIRMED [V]) to supply T and D for each side.
- Multi-segment (3+ selected keys): intermediate key gets in from segment k and out from segment k+1; apply bezier per consecutive pair; each pair has its own D, T, so speeds differ while x/y stay constant, which is the point of "Cubic Bezier" paste adapting to distance/time (CONFIRMED [CP]).
- Speed-mode paste (copy raw speed/influence) keeps raw numbers; Influence-only paste keeps existing speed (read-modify-write per dimension). Cubic-paste must recompute with 11.2.
- Overshoot caveat: only clamps from the property (Opacity 0-100, etc.). Elastic/bounce need extra helper keys (Mt. Mograph does this in Premiere and cleans them with Clean Keys, CONFIRMED [E]).

### 11.7 Pitfalls checklist
1. Influence outside 0.1-100 -> exception; clamp.
2. D = 0 -> divide by zero; handle.
3. T = 0 (two keys same time) -> skip.
4. Spatial vs non-spatial ease array length; Position with separated dimensions is non-spatial 1D each.
5. keyframeInTemporalEase on linear/hold keys returns placeholder values (commonly speed 0, influence 16.667); do not treat as curve. INFERRED
6. Selected keys on multiple properties: process each property independently, all with the same normalised curve.
7. Keyframe Polling analogue: ExtendScript has no selection-change event in CEP; poll `app.project.activeItem.selectedProperties` on timer or on panel focus (INFERRED design note).
8. Everything wrapped in one undo group; keep time value rounding to avoid drift (store 4 d.p. beziers).

## 12. Open questions
- Exact default influence/speed values, default Polling state, built-in library contents and names: not documented.
- Whether Mt. Mograph speed-slider values are raw AE speed (units/sec) or normalised: unstated.
- Behaviour on hold/linear keys, first/last keys, spatial arc-length handling: unstated; our spec is INFERRED.
- Tips and Tricks overlay (shortcut list) not captured; could contain modifier variants (e.g. in-only/out-only).
