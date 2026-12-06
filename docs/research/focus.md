# Research: Mt. Mograph Motion Studio "Focus Groups" and focus navigation

Purpose: behavioural spec for Sahaj equivalents. No code/UI/text copied. Date researched: 2026-12-06.

## 0. Source quality (read first)

The 11 product pages are thin marketing stubs, each a different slice of the same three controls (Create Group / Focus to Group / Focus Type) or the same five action buttons (Select / Visibility / Lock / Shy / Grab). **None states modifier keys, defaults, storage, or restore semantics.** Manual pages (motion-studio.mtmograph.com) are equally short. Anything beyond one-line descriptions is INFERRED.

| URL | Result |
|---|---|
| mtmograph.com/products/motion/tools/focus-to-group | OK, thin |
| .../create-focus-group | OK, thin |
| .../add-to-focus-group | OK, thin |
| .../remove-from-focus-group | OK, thin |
| .../focus-composition | OK, thin |
| .../focus-timeline | OK, thin |
| .../focus-both | OK, thin |
| .../focus-select | OK, thin |
| .../focus-visibility | OK, thin |
| .../focus-lock | OK, thin |
| .../focus-shy | OK, thin |
| motion-studio.mtmograph.com/ae-extension/focus/focus-tools, /focus-actions | OK, same text |
| motion-studio.mtmograph.com/llms-full.txt (chars 0-200000) | OK; contains Focus Groups blurb, Easing-page Focus, learning series Day 1/2 |
| motion.mtmograph.com/m-screens/home/libraries/focus, /focus+/focus+-kit, /focus+/focus+-groups | OK, thin (Focus+ = Motion 4 name) |
| motion-studio.mtmograph.com/ae-extension (index) | OK |

Not reached: llms-full.txt final ~29k chars (offset 200000 returned only a fragment), the dedicated focus-groups manual page body, Day 2 learning-series video text, YouTube descriptions.

## 1. Concept

| Statement | Status |
|---|---|
| A focus group is a "custom collection of user-specified layers" (Focus Groups / Focus+ Groups) | CONFIRMED (motion-studio.mtmograph.com/ae-extension; motion.mtmograph.com/m-screens/focus+/focus+-groups) |
| Groups are created from the current layer selection ("Create new group with selected layer(s)") | CONFIRMED (.../tools/focus-to-group) |
| Membership edited by Add Layer ("include selected layer(s) to group") and Remove Layer ("exclude selected layer(s) from group") | CONFIRMED (.../add-to-focus-group, .../remove-from-focus-group) |
| "Focus to Group": "temporarily isolate and control selected group(s)"; multiple groups can be focused at once ("single groups or multiple Focus Groups") | CONFIRMED (tools page; llms-full.txt Day 2 summary) |
| Focus is temporary and non-destructive: base Focus/Refocus "returns all layers to their original states"; "Non-destructive return to original layer states" | CONFIRMED (motion.mtmograph.com/.../libraries/focus; llms-full.txt Day 1) for layer Focus. For group focus: INFERRED same mechanism |
| Base Focus (non-group) solos selected layers in timeline and composition; Refocus resets | CONFIRMED (llms-full.txt) |
| Easing panel Focus has "Layers" mode (solo selected layers in timeline) and "Keyframes" mode (focus layers then set work area to span selected keyframes; prev/next keyframe buttons move between keyframe sets) | CONFIRMED (llms-full.txt). Reusable idea for Sahaj |
| A group has a layer label ("change Group layer labels" listed among Focus actions caption) | CONFIRMED weakly (llms-full.txt caption). Suggests a group is represented by a coloured/labelled "group layer" |
| Groups can span comps | UNKNOWN. INFERRED comp-scoped: tools act on "selected layers" of the active comp |
| Storage location (comments / markers / labels / XMP / panel settings) | NOT DOCUMENTED. INFERRED: in-project (a group must survive restarts and be shareable); likely a null/guide "group layer" or layer metadata, hinted by "Group layer(s)" wording and label-change action. Do not rely on this |
| Navigation between groups | NOT DOCUMENTED. INFERRED: a group list in the panel; clicking selects the group (the "selected group(s)" phrasing); multi-select = multi-focus |
| Modifier keys | NOT DOCUMENTED for any focus tool. Product-wide, Minis support modifier-based alternate functions (Motion Studio guide) but nothing focus-specific |
| Defaults (Focus Type default etc.) | NOT DOCUMENTED. Likely "All" (INFERRED) |
| Homepage mentions "Quick access Focus and Unfocus" button in footer, and Focus can be split into its own explodable panel | CONFIRMED (llms-full.txt) |

## 2. Per-tool spec

The 11 URLs are essentially "tool presets" of two UI clusters.

**Cluster A: Focus Tools** (pages: focus-to-group, create-focus-group, focus-composition, focus-timeline, focus-both). Controls identical on every page; the page title denotes the preset action that a one-click launcher runs.

| Control | Description (CONFIRMED) | Notes |
|---|---|---|
| Create Group | New group from selected layers | |
| Focus to Group | Temporarily isolate and control selected group(s) | |
| Focus Type | Toggle focus isolation mode: **All** = viewer + timeline; **Composition** = comp panel (visual view); **Timeline** = timeline panel (sequential view) | |

| Page | Tagline (CONFIRMED) | Effective action (INFERRED) |
|---|---|---|
| focus-to-group | "Turn the selection into a focus group" | create group from selection (and/or focus it) |
| create-focus-group | "starting a new focus group" | Create Group |
| focus-composition | "Show only the group in the comp" | Focus Type=Composition then Focus to Group: others hidden in the viewer (set not-visible), timeline untouched |
| focus-timeline | "Show only the group in the timeline" | Focus Type=Timeline: non-group layers made shy, shy filter enabled; viewer untouched |
| focus-both | "isolates the composition and timeline panels together" | Focus Type=All |

**Cluster B: Group (Focus) Actions** (pages: focus-select, focus-visibility, focus-lock, focus-shy, add/remove pages share group editing). Five buttons acting on the group's layers (CONFIRMED text):

| Button | Description | Page preset |
|---|---|---|
| Select | Toggle group layer(s) active selection state | focus-select: "Select the layers in a group" |
| Visibility | Toggle group layer(s) visibility (hide in composition) | focus-visibility: "Toggle the group on and off" |
| Lock | Toggle group layer(s) lock state (prevent editing) | focus-lock: "Lock the group" |
| Shy | Toggle group layer(s) shy state (hide in timeline) | focus-shy: "Make the group shy" |
| Grab | "Select all same selected property types in group layer(s)" (llms-full paraphrase: selects props of that type across the group's layers) | no dedicated page |

Add Layer / Remove Layer (add-to/remove-from pages): CONFIRMED act on currently selected layers; INFERRED no-ops with no selection and no target group; INFERRED removing the last layer leaves an empty group (or deletes it, unknown).

Toggle semantics: "Toggle" is CONFIRMED. Whether a mixed state (some on, some off) turns all on or all off is UNKNOWN; recommend: if any layer is off, turn all on; else all off.

## 3. How tools combine (INFERRED model)

1. Select layers, Create Group. Group persists.
2. Choose Focus Type (All / Composition / Timeline). Select one or more groups, Focus to Group: non-members are hidden (comp), made shy (timeline), or both; members remain editable ("isolate and control").
3. While focused, Cluster B buttons manipulate only the group's layers (toggle visibility/lock/shy/selection, grab properties).
4. Refocus/Unfocus restores every layer's original state (CONFIRMED for base Focus). Requires a per-layer snapshot taken at focus time.

## 4. Implementation notes for After Effects ExtendScript

### 4.1 Persisting membership
| Option | Pros | Cons |
|---|---|---|
| `Layer.id` (AE 22.0+/2022) stored in a project-level JSON | Stable across reorder/rename/duplicate-in-place; no layer mutation | Not in older AE; changes when layer is duplicated/copy-pasted to another comp; lookup via loop (no `layerByID` API) |
| Layer `comment` (`layer.comment`) with tag e.g. `[sahaj:grp=ID]` | Travels with layer on copy/paste, duplicate, precomp; visible in Comment column; works in all versions | User can edit/overwrite it; appended text must preserve user comments (parse+merge); undo-able but noisy |
| Layer label colour | Visible, native | Only 16 labels, user-owned meaning; use only as optional visual aid |
| Layer markers (named marker with JSON in `comment`) | Hidden from the Comment column | Pollutes marker UI and expressions that read markers; extra work to find/clean |
| Project XMP metadata (`app.project.xmpPacket`, or `XMPMeta` via `new ExternalObject("lib:AdobeXMPScript")`) | Invisible, project-wide, no layer mutation, good for the group registry (names, colours, order) | Stores only what you write; layer references still need id/comment; XMP lib load can fail; set `app.project.xmpPacket` is saved with project |
| CEP panel settings (localStorage / `app.settings`) | Easy | Not in project; lost on another machine; wrong for membership |

Recommended hybrid: **registry in project XMP** (group ID, name, colour, comp ID via `CompItem.id`/ item `id`), **membership by Layer.id when available (AE >= 22) with the comment tag as a fallback and re-link aid**. On load, resolve via id first, then tag. Feature-detect: `typeof layer.id !== "undefined"`. Item ids: `app.project.item(i).id` is stable within the project. Prune dead members lazily (layer deleted, wrap lookups in try/catch because accessing a removed layer throws "Object is invalid").

### 4.2 Snapshot and restore of per-layer state
- Capture per layer: `enabled` (eye), `solo`, `shy`, `locked`, `selected`, plus `comp.hideShyLayers`, `comp.time`/work area if the tool changes it. Key snapshot by Layer.id (or comp id + index+name fallback; index shifts when layers move).
- Store the snapshot in memory and mirror to XMP/temp JSON so a crash or panel reload does not strand layers hidden. Include a "Restore all" that clears any stale focus.
- Unlock before changing other properties (locked layers can still toggle `enabled/shy/locked`; they cannot be reordered/selected for editing). Order: read all states, then write.
- Avoid `solo` for isolation: it overrides the user's solos and mixes with the viewer; prefer setting `enabled=false` on non-members (matches the "hide in composition" wording) but preserve existing solo state in the snapshot. Note: layers with `audioEnabled`/audio-only: `enabled` is the video eye only; audio stays on. Camera and light layers: `enabled=false` on a camera changes the active camera; exclude cameras/lights by default or make it an option.
- Nested comps: hiding a precomp layer hides its content; focus is per-comp, apply only to the active comp unless cross-comp is explicitly built.
- Detect user changes during focus: when restoring, if a layer's current state differs from the focused state, the user changed it intentionally; decide policy (restore snapshot anyway, but keep a log).

### 4.3 Timeline vs viewer isolation
- Timeline focus: set `layer.shy = true` for non-members, `comp.hideShyLayers = true`. Restore both `shy` per layer and the comp flag. Do not leave `hideShyLayers` on if it was off.
- Viewer focus: `layer.enabled = false` for non-members.
- Both: combine; Focus Type maps to a bitmask {viewer, timeline}.
- Group actions: Visibility toggles `enabled`, Lock toggles `locked`, Shy toggles `shy`, Select sets `layer.selected`; Grab: iterate `layer.selectedProperties` of the selection, collect `matchName`, then set `prop.selected = true` for same-matchName properties on all group layers (expand needed? setting `selected` on a property works without expanding; props must be on the same layer type).
- Comp-level shy visibility button is also `comp.hideShyLayers`.

### 4.4 Opening/revealing
- `comp.openInViewer()` (returns Viewer; CompItem method, AE CS6+/CC) opens/activates a comp's viewer and makes it the active item; then `app.project.activeItem` is that comp. After `openInViewer`, panel focus: call `app.activeViewer.setActive()` to give the viewer focus (otherwise key-based commands go to the wrong panel).
- Timeline panel: no public API to scroll to a layer. Options: select the layer (`layer.selected = true`), then `app.executeCommand(...)` for "Reveal in timeline"/Selected Layer commands (command ids are undocumented and version dependent: use `app.findMenuCommandId("name")`, which is localised, so cache). Alternative: move `comp.time` to the layer's `inPoint`.
- Use `comp.layer(i).selected`, never rely on selecting in a comp that isn't active; check `app.project.activeItem === comp`.
- Jumping to a group in another comp: openInViewer, then apply focus.

### 4.5 Undo and transactions
- Wrap each user action in `app.beginUndoGroup("Sahaj: Focus")` / `app.endUndoGroup()` in a try/finally (an unclosed group breaks the undo stack). One group per action, none spanning async CEP round trips.
- Snapshot/registry writes to XMP are part of project changes and will dirty the project; make them part of the same undo group, or accept they are not undoable.
- Restore after Undo: user pressing Ctrl+Z after Focus reverts layer states but not your in-memory snapshot; on next Restore, reconcile by comparing the snapshot to the live state, or invalidate snapshots on a project/comp change.

### 4.6 Pitfalls
- Layer index is not an identity (changes on any reorder); never store plain indices.
- `Layer.id` absent in AE < 22; comment tags are duplicated when a layer is duplicated (two layers claim the same membership; harmless if dedup by tag on read; but with Layer.id registry duplicates are not members: decide whether duplicated layers join the group).
- Copy-pasting layers into another comp: new ids; the comment tag survives (useful for cross-comp groups, ambiguity possible).
- `app.project.xmpPacket` writes do not mark the project dirty reliably in all versions; verify save.
- Locked/guide/adjustment layers: guide layers are not rendered but visible; consider excluding adjustment layers from hiding if the group relies on them (user toggle).
- Focus state must survive panel reload and project save/close: if the project is saved while focused, other layers stay hidden. Provide visible "focused" indicator and auto-restore prompt on project open (detect via stored XMP flag).
- Multi-selection of groups across different comps: scope focus per comp.
- ExtendScript runs on the main thread; large comps (1000+ layers) need single pass loops and avoid `comp.layer(i)` re-resolution in nested loops.
- Safe-guard: never run on a comp when `app.project.activeItem` is not a CompItem; check `layer instanceof AVLayer/ShapeLayer` before `solo`/`audioEnabled` accesses.

## 5. Open questions (could not be confirmed from sources)
1. Where Motion stores groups (possible null "group layer" with label? the "Group layer labels" caption hints at layers acting as groups).
2. Whether groups can span comps; whether Focus applies to non-active comps.
3. Default Focus Type and all modifier-key variants (nothing documented for focus tools).
4. Exact mixed-state toggle rule; behaviour on empty/deleted groups; naming/renaming and navigation UI between groups.
5. Whether focus uses solo or enabled/shy toggles internally (taglines "hide in composition" / "hide in timeline" suggest enabled/shy).
