# Customization research: Motion Studio (mtmograph) as reference for Sahaj

Sources (all fetched 2026-12-06; the pages are summarised by a fetch model, so wording is paraphrase):
- S1 https://motion-studio.mtmograph.com/motion-mini (OK)
- S2 https://motion-studio.mtmograph.com/libraries/scripts (OK)
- S3 https://motion-studio.mtmograph.com/ae-extension/homepage (OK)
- S4 https://motion-studio.mtmograph.com/llms-full.txt (OK; 229k chars, chars 0-200000 read, last 29k unread)
- S5 WebSearch results (product pages: mtmograph.com/products/motion-4 etc.). Page /motion-studio-exclusive-feature-list returned 404.

Label key: CONFIRMED = stated in a cited source. INFERRED = my deduction. Not documented = sources are silent.

## 1. Architecture (important framing)
| Statement | Status |
|---|---|
| Motion Studio is a desktop app plus 5 AE panels and 1 Illustrator panel; panels are installed from the app, need Creative Cloud running, appear under Window > Extensions | CONFIRMED (S4) |
| Panels can be "exploded" into separate panels: Main, Color, Easing, Focus, Motion Mini | CONFIRMED (S4) |
| Panel updates are pushed via the desktop app; panels show an update notice | CONFIRMED (S4) |
| Customization (Minis, scripts, palettes, easings) is authored in the desktop app and live-synced to the AE panel | CONFIRMED (S1, S2, S4) |
| Desktop app and panel share a local store (a `motion-studio-stable` folder in AppData/Application Support with a `db` folder) | CONFIRMED (S4) |
| Transport between app and panel (local socket/file watch) is unknown | INFERRED (not documented) |

## 2. Home / layout of the AE panel (S3, S4: CONFIRMED unless noted)
Top to bottom:
1. Navigation bar with search (searches tools, settings, easings, palettes).
2. Anchor point tool (widget).
3. Easing graph, in/out influence sliders (centre pill mirrors both; click pill applies to selected keys), auto-bezier / linear / hold buttons.
4. Workflows bar: 3 customizable pinned tools (middle group).
5. Tools section: user's favourite tools (bottom group).
6. Footer: Palettes, Easing Library, Focus/Unfocus quick buttons.
7. Menu (bottom-left), Settings (bottom-right), Info bar (tooltips/hints).

- Tools page = library of all tools and workflows; many icons open sub-flows or apply Effect Controls/expressions (S4).
- No tabs or category tree for tools is documented on the homepage. Tool categories: Not documented.
- Recents: only Vectors have a History collection; Fonts have favourites and custom Collections (S4). No global recents.

## 3. Customization
| Feature | Behaviour | Status |
|---|---|---|
| Pin tools | Tools page > "Pin Tools" button enters pin mode; click tools to select/deselect for Home | CONFIRMED (S3) |
| Reorder | Drag pinned tools on Home | CONFIRMED (S3) |
| Hide from search | Unused tools can be hidden from Search | CONFIRMED (S4) |
| Defaults groups | Common workflows in middle group, favourites in bottom group; users can pin, reorder, remove | CONFIRMED (S4) |
| Widgets | Homepage Display setting: Easing and Anchor widgets both / either / neither | CONFIRMED (S3) |
| Search bar style | Compact (recommended), Extended, or only appears when scrolling the header | CONFIRMED (S3) |
| Custom toolbars | No standalone feature; Workflows bar and Motion Mini are the equivalents | CONFIRMED (S4) |
| Themes | Not documented | CONFIRMED absent |
| Compact vs expanded | Only search bar style and the minified Motion Mini UI; panel-size behaviour not documented | CONFIRMED (S4) |
| Keyboard shortcuts | A shortcut-list icon exists in the desktop app header; per-tool in-panel keys exist (Easing: Cmd/Ctrl+click opens multiple panels, Shift+drag locks speed 0; Anchor: Cmd+click centres). No documented user rebinding. | CONFIRMED (S4) |
| Per-tool defaults | Tool defaults (parameters) are stored and reset by deleting the config folder | CONFIRMED (S4) |
| Backup & Restore | Settings > Backup (May 2026 release) | CONFIRMED (S4) |

## 4. Motion Mini
- What: a compact companion panel that holds the user's most-used tools; configured in the desktop app, not in AE (S1, S5: CONFIRMED). Runs standalone or with the app; included with the product (S5).
- Mini = a preset (a named tool set). Mini Library = grid of Minis; defaults ship on first install (editable/deletable). Only the Active Mini shows in the AE panel. "Set as Active Mini" button in header; sidebar tabs "Active" and "Imported" (S1: CONFIRMED).
- Mini Builder: title editable; "Add Tool +" opens Tools modal (also individual easings, palettes, custom colour swatches, Re-Keys, scripts); hover + trash icon removes; drag to reorder icons in the Mini bar or the parameter blocks; per-tool default parameters shown below the bar and applied on click; per-tool display name and icon colour (S1, S4: CONFIRMED).
- Export/Import Mini: save dialog, file named after the Mini; imports land under "Imported" (S1: CONFIRMED). File format: not documented (INFERRED JSON).
- Edits appear live in the AE panel (S1: CONFIRMED).
- Mini panel is vertical vs horizontal / floating vs docked: Not documented (it is a normal CEP panel, so dockable: INFERRED).
- Limitation: one active Mini at a time, authored outside AE (INFERRED from S1).

## 5. Scripts library (S2, S4)
- Scripts live in an in-app Scripts Library; scripts are created/edited in a built-in editor (footer action opens the Scripts Edit Page) with a Snippets window (search, copy, inject AE scripting snippets). CONFIRMED.
- Side panel: rename, notes. Context menu: Export Script, Duplicate, Add to Mini, Delete. CONFIRMED.
- Add to Mini lists Minis; a script can be in many Minis; each shows as "Linked Mini"; the Mini side can "Unlink". CONFIRMED.
- Inside a Mini a script can change name, icon, colour; by default linked to the Library copy (edits propagate); "edit" goes to the Scripts page; "unlink" makes an independent copy edited in the Mini. CONFIRMED.
- Run: one click in the AE Mini panel; automatically wrapped in an Undo Group (script's own undo group overrides); errors surface in the UI. CONFIRMED.
- Import: not documented (export only, for sharing/moving machines). No categories or folders documented. Importing .jsx/.jsxbin files from disk: Not documented. Custom icon upload: Not documented (only icon colour confirmed).
- Example script shipped: animationCompare. CONFIRMED.

## 6. Settings, sync, export
| Item | Detail | Status |
|---|---|---|
| Palettes | export JSON or ASE; import JSON/ASE (CMYK profile prompt) | CONFIRMED S4 |
| Easings | export/import JSON | CONFIRMED S4 |
| Minis | export/import | CONFIRMED S4 |
| Scripts | export only | CONFIRMED S4 |
| Vectors | export SVG/PNG/JPG/HTML; defaults for size 100-10000 px, background, drag folder | CONFIRMED S4 |
| Re-Keys | export | CONFIRMED S4 |
| Whole-config backup | Settings > Backup & Restore | CONFIRMED S4 |
| Reset | delete `motion-studio-stable` folder (back up `db` first) | CONFIRMED S4 |
| Live sync | palette/easing changes appear immediately in open panels | CONFIRMED S4 |
| Cloud sync across machines | not documented | absent |

## 7. Design notes for Sahaj

### Principles taken from the reference (behaviour only)
1. Separate "all tools" (catalogue) from "what I see" (pinned/visible). Pinning is a mode on the catalogue, not a per-tool menu.
2. A named, switchable tool set (their Mini) is a strong, simple custom-toolbar model. Their weakness: authored in a separate app, one active set. Sahaj can edit in-panel and show several.
3. Linked vs unlinked scripts (reference vs copy) is a good mental model.
4. Auto Undo Group around every script run; surface errors in the panel.
5. Search includes settings as well as tools.

### Proposed feature set
| Feature | Design |
|---|---|
| Catalogue | Home/Tools view with categories (e.g. Layers, Keyframes, Shape, Text, Expressions, Render, Utilities), grid + list toggle, search (name, alias, category, settings) |
| Favourites bar | Slim strip on top (or bottom) of the panel; star toggle on each tool or Edit mode (checkboxes, like their pin mode); drag to reorder; cap by width, overflow in a "more" menu |
| Recents | Row of last N run tools (ring buffer, default 8, clearable); optional |
| Visibility/order per category | Edit mode: eye toggle (hidden tools vanish from grid and optionally from search) and drag handle; "Reset category" |
| Custom toolbars ("Decks") | User creates named toolbars: ordered list of items (built-in tool, user script, expression snippet, preset). Per-item label, icon (built-in set, colour, or user image), default params. Switcher dropdown in the header; option to pop a deck out as its own dockable CEP panel (second extension in manifest, state shared via file store) |
| User script launcher | "Add script": pick .jsx or .jsxbin via CEP file picker (`cep.fs.showOpenDialogEx`); choose Link (reference the path) or Import (copy into Sahaj's user-data folder). Store id, name, notes, icon, category, path, mode. Run: host `evalFile` inside `app.beginUndoGroup(name)` / `endUndoGroup` (note: a script that opens its own group, or uses `app.executeCommand`, may need it disabled via per-script flag). Show caught errors (message, line, file) in a toast/log. Detect missing/moved file for Link mode and offer re-locate |
| Custom icons | PNG/SVG file picker, copy into user-data `icons/`, downsample to 2 sizes for HiDPI; fallback to letter badge; colour tint option |
| Shortcuts | See pitfalls; in-panel hotkeys while the panel is focused, user-assignable per tool; a conflict checker; optional "Install shortcut scripts" generator that writes .jsx wrappers into AE's Scripts/ShortcutKeys folder (user binds keys in AE via Edit > Keyboard Shortcuts, or via the Scripts menu) |
| Layout modes | Compact (icons only), Comfortable (icon + label), Expanded (with params); auto-switch by panel width breakpoints, plus manual override. Orientation auto: horizontal when wide and short |
| Themes | Follow AE UI brightness via `CSInterface.getHostEnvironment().appSkinInfo` + `addEventListener(CSInterface.THEME_COLOR_CHANGED_EVENT, ...)`; accent colour override; optional density |
| Settings export/import | One JSON file `sahaj-settings.v1.json`: `{schemaVersion, favourites[], hidden{}, order{}, decks[], scripts[] (metadata + embedded source optional), icons (base64 optional), layout, theme, shortcuts}`. Import = merge or replace, with preview diff, validation, automatic backup of previous config. Separate per-deck export (like Mini export) and per-script export |
| Persistence | `window.localStorage` is per-extension but fragile; prefer JSON files in `SystemPath.USER_DATA`/Sahaj via `cep.fs` or Node (if `--enable-nodejs` in manifest), written atomically, with a `.bak` and version field for migrations |

### Pitfalls
- CEP keyboard: a panel receives keys only while it has focus; AE's own shortcuts are not bindable from CEP. Panel `keydown` handlers cannot see keys when the user is in the timeline or comp. Mitigation: wrapper .jsx scripts in the Scripts/ShortcutKeys folder bound through AE's shortcut editor (needs Allow Scripts to Write Files and Access Network enabled for file writes). Some keys (Space etc.) are swallowed by the host even in focus; register key-event interest with `CSInterface.registerKeyEventsInterest` to forward keys (works per platform, flaky on macOS).
- .jsxbin: binary compiled; cannot be inspected or edited in the editor; `$.evalFile` works but warn the user; no syntax pre-validation.
- Script trust: running arbitrary .jsx is by design but show path/hash, never auto-run imported scripts, and strip nothing silently. Imported settings JSON containing scripts must require confirmation.
- Linked scripts break when paths change (drive letters, other machine); store relative-to-user-data for imported copies.
- ExtendScript is ES3: no JSON object in old hosts (include json2 polyfill), no `let/const`; evaluate user paths with proper escaping (backslashes, quotes) to avoid injection when building `evalScript` strings; pass data via JSON-encoded args.
- Undo groups: unbalanced beginUndoGroup on error leaves AE in a bad state; always wrap try/finally.
- Panel flicker/reload: changing the extension's persistent flag or window size via CEP is limited; do not rely on programmatic resize (docked panels are sized by AE). Design with responsive CSS and breakpoints.
- Multi-panel state sync: second panel (deck pop-out) needs a shared store plus `CSEvent` dispatch to stay live; avoid two writers.
- Drag-and-drop reorder in CEP Chromium works with HTML5 DnD or pointer events; HTML5 DnD of files from OS into the panel is limited on some builds, so keep a file-picker route.
- Don't ship their default tool sets, icons, labels or layout; define Sahaj's own taxonomy.

## 8. Open questions
- Minis/script file formats and the app-to-panel transport are not documented.
- Whether the unread tail (chars 200000+) of llms-full.txt documents Settings, Backup contents or themes.
- Panel resize/compact behaviour of Motion Mini is undocumented; hands-on trial would resolve it.
- Should Sahaj require a desktop companion (their model) or stay panel-only (recommended: panel-only, with JSON export)?
