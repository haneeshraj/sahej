# Colour management research: Ray Dynamic Color (reference) and AE implementation notes

Status of sources: aescripts.com pages returned HTTP 403 to WebFetch (product page, forums, learn page, toolfarm). Facts below come from search-result snippets and the pages that did load. Anything not directly seen is marked INFERRED. Treat the CONFIRMED rows as secondary-source confirmed, not first-party read.

Sources used (S#):
- S1 https://aaeplugins.com/plugins/ray-dynamic-color-2/ (mirror description, loaded)
- S2 https://lesterbanks.com/2016/08/relax-everyone-ray-dynamic-color-2/ (loaded)
- S3 https://flock.podia.com/p/courses/ray-dynamic-color-resources/357628-introduction/1017921-installation-guide (loaded; lesson index)
- S4 WebSearch snippets of aescripts.com/ray-dynamic-color/ (page itself 403), aescripts.com/learn/dynamic-coloring-and-palettes-tutorial (403), aescripts forum threads (403)
- S5 search snippet summarising aescripts version history (2.5.x items)

## 1. Product facts

| Item | Value | Status |
|---|---|---|
| Name | Ray Dynamic Color (v1), Ray Dynamic Color 2 (2016), 2.5.x line (latest seen 2.5.10, ~Aug 2024) | CONFIRMED S2, S4, S5 (2.5.10 date from mirror sites, weaker) |
| Author | Sander van Dijk, Flock (flock.podia.com). NOT "Ray Mazza"; "Ray" is the product-family name (Ray Dynamic Texture, Ray Dynamic Color) | CONFIRMED S3, S4 |
| Price | $29.99 single user; $14.99 upgrade from v1 | CONFIRMED S1, S2 |
| Delivery | ScriptUI panel (.jsxbin) in Window menu; aescripts manager or manual copy to ScriptUI Panels | CONFIRMED S3 |
| AE support | CC 2017 to 2024 | CONFIRMED S1 |
| Integrations | KBar button ("Run JSX/JSXBIN File", named "Swap"), Overlord (Ray works with it) | CONFIRMED S3 |
| Output portability | Links are native AE expressions, so projects work on machines without Ray installed | CONFIRMED S4 (FAQ snippet), S1 |
| Docs structure | Lessons: How-To, What's new 2.0, What's new 2.5, Installation, Support; downloadable colour palettes; tutorials: Coloring & Palettes, Changing Colors, Changing Color Palettes, Share Color Palettes, Randomize & Cycle Colors, Resolve Color Difference; Q&A: link comp name to palette, colour passes, import/export palettes | CONFIRMED S3 (titles only; bodies not readable) |

## 2. Feature breakdown

| Area | Behaviour | Status |
|---|---|---|
| Palettes: storage | Palettes live in the project; INFERRED as a control layer carrying Color Control effects, one per swatch, because links are expressions that must reference something inside the project. Palette name appears to be a layer/comp-level identifier; renaming is "safe" and does not break links. | Existence of expression links CONFIRMED S1/S4; storage object INFERRED |
| Palette limit | Raised to 500 colours in 2.5.3 | CONFIRMED S5 |
| Palette creation | (a) Add colours manually (also "without leaving your composition", i.e. add from current selection/colour). (b) Extract colours from selected layers/scene into a new palette. (c) Import ASE. (d) Downloadable palette packs. No evidence of image-sampling or harmony generation. | (a) S2 CONFIRMED; (b) S1/S4 CONFIRMED; (c) S1/S2 CONFIRMED; harmonies: absence INFERRED |
| Palette management | Multiple palettes; default names improved in 2.5; remembers last palette used; palette list refresh improved in 2.5; palette can be linked to a comp name (Q&A "Link Comp name to Color Palette") | 2.5 items CONFIRMED S5; comp-name link title CONFIRMED S3, mechanism INFERRED |
| Import/export | ASE import and export (added in v2) | CONFIRMED S1, S4 |
| Apply colour | One click on a swatch applies to selected layers/properties: shape fills and strokes (individually controllable), text, solids, effect colour params (tutorial notes it works with all layers and effects such as Tint). Two modes: apply with expression link (dynamic) or static value (also "expression-free coloring"). | CONFIRMED S1, S2, S4 |
| Text | Text layers have no native colour property, so Ray applies a Fill effect; forum notes this overrides any text stroke. | CONFIRMED S4 (forum comment title) |
| Gradients | Not mentioned anywhere. | INFERRED unsupported |
| Link / unlink | Link existing colours to a palette (matches by value or picks swatch); unlink = bake values and remove expressions. | CONFIRMED S1 ("bake values and remove the expressions") |
| Change colour | Edit swatch, every linked property updates (expression-driven). Tutorials "Changing Colors", "Changing Color Palettes" (swap whole palette on a set of linked items). | Behaviour CONFIRMED S1; palette-swap mechanism INFERRED (expression references palette by name, so switching palette retargets the name) |
| Swap | Swaps colours of any two selected colour properties, excluding properties with keyframes; KBar button | CONFIRMED S5, S3 |
| Randomize / cycle | Randomize or cycle a palette's colours | CONFIRMED S1/S5; details INFERRED |
| Resolve colour difference | Helps merge scenes/projects whose palettes differ ("Scene merging") | CONFIRMED S1 title; mechanism INFERRED (match by name/value and remap) |
| Colour passes | Q&A topic exists | CONFIRMED title S3 only |
| Share palettes | Tutorial exists; mechanism ASE and/or palette comp | INFERRED |
| UI | v2 compact UI; loading bar; error messages togglable in settings; button states show applicability | CONFIRMED S2, S5 |
| Not found | HSB batch shifting of whole palette, harmonies, image palette extraction, find and replace across project by tolerance, Essential Graphics/MOGRT guidance | Absence INFERRED; these are our differentiation space |

Edge cases (mostly INFERRED unless noted): keyframed colour properties skipped by Swap (CONFIRMED); text stroke clobbered by Fill effect (CONFIRMED); shape layers with many groups need per-fill traversal; precomps need selection inside each comp; expression-linked properties cannot be manually keyframed; renaming control layer breaks name-based expressions unless handled (Ray claims it handles palette rename safely).

## 3. Comparable tools (brief)
- Swatcheroo (aescripts): swatch/colour replacement oriented; INFERRED.
- AE native: Color Control effect + expression pickwhip; Essential Graphics colour property (exposed for MOGRT, one colour param per exposed property); Adobe Color / CC Libraries panel for swatches (not linked live inside AE comps).
- Gap to beat: reliable ID-based links, project-wide find/replace with tolerance, palette harmonies, OKLCH batch edits, MOGRT export awareness, ASE round-trip with names.

## 4. Implementation notes for After Effects ExtendScript

### 4.1 Data model
- Palette = a null/solid-less guide layer "SAHAJ Palette: <name>" (shape or null layer, guideLayer = true, locked, shy) in a dedicated project comp or in the host comp. Each swatch = one Color Control effect (`ADBE Color Control`) with `property("Color")`. Effect name = swatch name; store a stable ID in the layer comment as JSON (`{"v":1,"id":"p_ab12","swatches":[{"id":"s_01","name":"Primary"}...]}`) and in each effect's `name` use `"<index> | <name>"` or keep a separate ID map. Effect `matchName` is fixed, so the ID must live in name/comment; layer/effect names are the only free-text slots (no custom metadata API on layers; `app.project.XMPPacket` / `comp.comment` / `layer.comment` are available).
- Alternative for cross-comp palettes: a single palette comp "SAHAJ Palettes" with one layer per palette; expressions use `comp("SAHAJ Palettes").layer("P:primary-id").effect("S:s_01")("Color")`. Works across all comps, survives precomping, and is MOGRT-unfriendly (MOGRT needs the source inside the exported comp).
- Link expression (name-based, rename-robust trick): reference by ID-ish stable names, never the user-visible label. Display label lives in the comment map; the layer/effect name is `S:s_01`. Renaming in UI only changes the map, so expressions never break. Reference by index is fragile (reordering).
- Palette swap for a group: expression reads a selector, e.g. `var P = thisComp.layer("SAHAJ Controls").effect("Palette")("Menu")` or a comp-name-derived palette ID; keep expressions short and uniform: `comp("SAHAJ Palettes").layer("P:"+pid).effect("S:s_01")("Color")`.
- Engine: expression engine setting (ExtendScript vs JavaScript) is per project; write ES3-compatible expressions (no arrow functions) for the legacy engine, test both. `expressionEnabled` and `expressionError` on Property help verify a link after writing.

### 4.2 Scanning for colour properties
- Walk `property.numProperties` recursively; select where `prop.propertyValueType === PropertyValueType.COLOR`. `prop.propertyType === PropertyType.PROPERTY`.
- Shape layers: `layer.property("ADBE Root Vectors Group")` -> groups (`ADBE Vector Group`) -> `ADBE Vectors Group` -> `ADBE Vector Graphic - Fill` (colour `ADBE Vector Fill Color`), `ADBE Vector Graphic - Stroke` (`ADBE Vector Stroke Color`), gradient fill/stroke (`ADBE Vector Graphic - G-Fill`) colours are not Property colours (gradient stops live in the Gradient Colors, not scriptable).
- Effects: `layer.property("ADBE Effect Parade")`, iterate; colour params are COLOR typed (Fill, Tint Map Black/White, Colorama is gradient (not scriptable), CC effects, Drop Shadow colour, Glow colours, 3rd-party).
- Text: Source Text is `PropertyValueType.TEXT_DOCUMENT`. Read `TextDocument.fillColor` / `strokeColor` (`applyFill`, `applyStroke`, arrays [r,g,b]); write by `td = prop.value; td.fillColor = [..]; prop.setValue(td)`. This colours the whole layer (per-range styling not exposed in older versions; AE 24+ exposes limited `TextDocument` ranges only via `characterRange` in newer scripting? INFERRED, verify). Text cannot carry an expression link for fill via TextDocument except through Text Animator Fill Color (`ADBE Text Animator Properties` -> `ADBE Text Fill Color`, a COLOR property, link-able) or Fill effect. Recommended: Text Animator "Fill Color" with Range Selector 0-100%, or Fill effect like Ray (note stroke override).
- Solids: `layer.source.mainSource.color` (static, no expression); to link, add Fill effect or change solid colour via effect; or convert use `ADBE Fill` with expression.
- Layer label colour (`layer.label`) is an integer index, not a free colour.
- Project scan: `app.project.items`, filter `instanceof CompItem`; layers via `comp.layers`; precomp traversal via `layer.source`. Cache visited comp IDs.
- Keyframed colour props: `prop.numKeys > 0` -> `setValueAtKey` per key or skip; expression + keys: expression overrides keys.
- Disabled-by-expression properties: `prop.canSetExpression` before writing; `prop.expressionEnabled`.

### 4.3 Reading and writing
- Colour values are float arrays 0-1 `[r,g,b,a]` in the project working space; linearised if "Linearize Working Space" is on, in that case values are in linear light for blending but UI shows display values; the property still stores the numbers as typed (no conversion in scripting). Expressions return same space. Pitfall: ICC working space changes between projects; compare in the same space.
- Comparing colours: use tolerance (deltaE in OKLab, e.g. 0.01), not equality.
- Eyedropper: no scripting API to sample screen/comp pixels. Options: (1) CEP `window.cep.process`/ native not available; (2) panel HTML EyeDropper API (Chromium `window.EyeDropper`) may work in CEP Chromium versions 9+ depending on the CEF build; test; (3) `app.executeCommand` can't invoke the eyedropper; (4) sample layer via expression `thisLayer.sampleImage(point, radius, postEffect, time)` in a temp expression then read `prop.value`, set expression, read value, remove it: works for a chosen point of a layer (recommended "pick at point" workflow); (5) render a still and read pixels in JS. No cursor tracking.

### 4.4 Colour math (all in JS in the panel; keep ExtendScript copy minimal)
- sRGB <-> linear: `c<=0.04045? c/12.92 : ((c+0.055)/1.055)^2.4` and inverse.
- HSB/HSL: standard hexcone formulas. OKLCH: linear sRGB -> LMS via M1 -> cube root -> OKLab via M2 -> LCH (C = hypot(a,b), h = atan2(b,a)). Use OKLCH for batch lightness/chroma/hue shifts, with gamut clipping by chroma reduction (binary search on C until in sRGB) rather than channel clamp.
- Harmonies (hue offsets on H in OKLCH or HSB): complementary 180, analogous +-30, triadic 120/240, split-complement 150/210, tetradic 90/180/270; tints/shades ramp on L.
- Palette batch ops: shift H/S/L/C over all swatches (linked properties update live because expressions read the swatch). Contrast checking via WCAG relative luminance or APCA.

### 4.5 ASE (Adobe Swatch Exchange) format
- Big-endian. Header: ASCII `ASEF`, uint16 major 1, uint16 minor 0, uint32 block count.
- Block: uint16 type, uint32 length, then payload. Types: `0xC001` group start, `0xC002` group end (no payload), `0x0001` colour entry.
- Colour entry payload: uint16 name length in UTF-16 code units INCLUDING trailing null, name UTF-16BE with null, 4-char colour model (`RGB `, `CMYK`, `LAB `, `Gray`), floats (uint32 big-endian IEEE754) 3 for RGB (0-1), 4 CMYK (0-1), 3 LAB (L 0-1 = L/100, a, b raw), 1 Gray; then uint16 colour type: 0 Global, 1 Spot, 2 Normal.
- Group start payload: name (same encoding). ASE has no alpha; AE colours are RGB so export RGB model, convert CMYK/LAB on import. Write via `File` with `encoding = "BINARY"`, build bytes through `String.fromCharCode`; or do it in the CEP panel using Node `fs` (easier; Buffer.writeFloatBE). Prefer Node side.

### 4.6 Undo, performance, robustness
- Wrap each user action in `app.beginUndoGroup("Sahaj: ...")` / `app.endUndoGroup()`; always end in `finally`. Calls from CEP `evalScript` run on UI thread; large scans block AE: chunk by comp, report progress back.
- Batch cost: setting expressions on thousands of properties is slow; each expression is evaluated every frame render. Use a shared palette comp and short expressions; avoid `thisComp.layer(...).effect(...)` string concatenation in hot loops. Prefer a single "pid" lookup. Consider baking (unlink) before render farm export when sharing.
- Unlink/bake: read `prop.value` (evaluated with expression), `prop.expression = ""`, `prop.setValue(v)`; for properties with keys keep keys. Order matters: read before clearing.
- Link robustness: validate with `prop.expressionError`; detect orphan links by scanning expressions for `SAHAJ` token; provide "relink missing" mapping dialog (match by swatch ID, then name, then nearest colour).
- Selected properties: `comp.selectedProperties` (includes effect/property groups; filter by value type); `comp.selectedLayers`. Shape contents selection returns property groups; recursion needed.
- Pitfalls: effect/layer names must be unique within a layer for name-based indexing; localised AE: use matchNames not display names; `property("Color")` on Color Control by display name is locale-dependent (use `"ADBE Color Control-0001"`); setting a Fill effect colour property id `ADBE Fill-0002`; Essential Graphics: a colour property cannot be exposed if it carries an expression-referenced external comp item; for MOGRT keep the palette layer inside the exported comp and expose swatch Color Control effects; unexposed linked properties still work. CEP is deprecated in favour of UXP for AE, but CEP remains supported through AE 2025-2026 with debug flags; confirm when targeting.

## 5. Proposed differentiators for Sahaj (own design, INFERRED value)
Live palette with stable IDs; project-wide find/replace with OKLab tolerance and preview list; palette extraction from image/comp frame (k-means in OKLab in panel); harmonies; batch HSB/OKLCH on palette with before/after; named roles (Primary, Background, Text) with contrast warnings; ASE and JSON/CSS-variable round-trip; per-comp palette variants and A/B switch; bake/unlink; MOGRT-ready export mode; gradient support through Gradient Ramp effect colour params.

## 6. Open questions
- First-party How-To and What's-new text unreadable (403): verify exact control list, where palette data is stored, and extraction rules by installing the demo or watching the tutorials.
- Does Ray drive swap of palettes by comp name (Q&A title suggests so)?
- Eyedropper availability in the target CEP/CEF version; per-range TextDocument access in current AE.
