<p align="center">
  <img src="docs/images/hero.png" alt="Four Sahaj panels: the easing speed graph with sliders, Marker Motion, a live color palette and the Layout tools" width="100%">
</p>

# Sahaj

**Make it effortless.** A free, open source motion design toolkit for Adobe After Effects: more
than 80 tools in one dockable panel, presets wherever a setting is worth keeping, a slim
favorites bar (Sahaj Mini), and your own scripts as tools.

[Install](#install) · [A tour](#a-tour) · [How it works](#how-it-works) ·
[Troubleshooting](#troubleshooting) · [Development](#development) ·
[Contributing](CONTRIBUTING.md) · [License](#license) · [Changelog](CHANGELOG.md)

## Highlights

- **Repeat animation at markers.** Marker Motion copies the selected keyframes to every marker,
  or grows them, so each repetition carries on from the last.
- **Animate to music.** Beat Markers puts a marker on every beat of a track, ready for Marker
  Motion.
- **Stagger anything.** Layers or keyframes, by an interval, as a chain, or along a curve.
- **Motion in one click.** Loop, Wiggle with sliders, and Inertia or Bounce wherever a move
  stops, as keyframes you can edit or a live expression.
- **Rigs.** Vertex Nulls puts a null on every point of a path or mask; Connect Layers draws a live
  line between layers; Follow Path sends layers along a path; Parent to Null gives a selection
  one null to move it by.
- **Text.** Textify animates text in and out a letter, word or line at a time, with RGB split,
  reflection, shadow and clipping extras; Split Text breaks text into letters, words or lines
  that stay where they were; Counter makes numbers count up or down.
- **Easing you can see.** A curve editor, exact influence, and a speed graph with sliders; one
  curve fits any keyframes; copy, paste and keep your favorite curves.
- **Layout.** Align, distribute, arrange in a grid, composition guide grids, anchor points, flip.
- **Color.** Palettes linked to the colors they set: change a swatch and the project follows.
- **Project.** Sort, rename with patterns (expressions follow the new names), trim, decompose,
  copy compositions, split shape layers by group, and focus groups that isolate layers and put
  everything back.
- **Calm by default.** Pages open with their main choices; the rest is one click away.
- **Safe.** Every action is one undo step, says what it changed, and asks before deleting.

## Install

**Needs:** After Effects 2023 (23.0) or later, on Windows 10 / 11 or macOS.

### The download (recommended)

1. Download `Sahaj-1.4.0.zip` from [Releases](../../releases) and unzip the whole folder.
2. Close After Effects.
3. Run the installer:
   - **Windows:** double-click **Install Sahaj.bat**. If Windows says it protected your PC, click
     **More info**, then **Run anyway**.
   - **macOS:** right-click **Install Sahaj.command** and choose **Open** (macOS asks the first time
     because the file came from the internet).
4. Open After Effects, then **Window > Extensions > Sahaj**. **Sahaj Mini** is in the same menu.

The installer copies Sahaj into your own Adobe extensions folder (no administrator rights) and
lets After Effects load extensions that do not come from Adobe Exchange (`PlayerDebugMode`).

<details>
<summary><b>Other ways to install</b></summary>

**With a ZXP installer.** Any ZXP installer can install `Sahaj-1.4.0.zxp`, for example the free
ZXP Installer from aescripts + aeplugins, or Adobe's Unified Plugin Installer Agent, which comes
with the Creative Cloud app:

```bat
"C:\Program Files\Common Files\Adobe\Adobe Desktop Common\RemoteComponents\UPI\UnifiedPluginInstallerAgent\UnifiedPluginInstallerAgent.exe" /install Sahaj-1.4.0.zxp
```

```sh
"/Library/Application Support/Adobe/Adobe Desktop Common/RemoteComponents/UPI/UnifiedPluginInstallerAgent/UnifiedPluginInstallerAgent.app/Contents/MacOS/UnifiedPluginInstallerAgent" --install Sahaj-1.4.0.zxp
```

**By hand.** A `.zxp` is a zip file. Unzip it into a folder named `dev.sahaj.ae` in your
extensions folder, then allow extensions from outside Adobe Exchange:

| | Extensions folder | Allow |
|---|---|---|
| Windows | `%APPDATA%\Adobe\CEP\extensions\dev.sahaj.ae` | `reg add HKCU\Software\Adobe\CSXS.11 /v PlayerDebugMode /t REG_SZ /d 1 /f` and the same for `CSXS.12` |
| macOS | `~/Library/Application Support/Adobe/CEP/extensions/dev.sahaj.ae` | `defaults write com.adobe.CSXS.11 PlayerDebugMode 1` and the same for `CSXS.12` |

</details>

**Update:** run the new version's installer; it replaces the old one. Your settings stay.
**Uninstall:** double-click **Uninstall Sahaj.bat** on Windows, or run
`bash "Install Sahaj.command" --uninstall` on macOS. Settings and presets are kept (see
[Where things are kept](#where-things-are-kept)) until you delete them.

## A tour

The tabs along the top are the categories: **Favorites, Animate, Easing, Layout, Color, Project**
and **Customize**. The bar under them shows what the tools will act on (the composition, how many
layers and keyframes are selected).

### Animate

<p align="center"><img src="docs/images/animate.png" alt="The Animate board, Marker Motion set to Grow, Stagger along a curve, and Vertex Nulls" width="100%"></p>

**Marker Motion** takes the keyframes you selected and plays them again at every marker, on the
layer or in the composition (Alt switches the source for one click).

<p align="center"><img src="docs/images/marker-motion.svg" alt="Diagram: two keyframes going from 100 to 120; Copier repeats 100 to 120 at every marker; Grow goes 100 to 120, then 120 to 140, 140 to 160 and 160 to 180" width="100%"></p>

- **Copier** repeats the same move. **Grow** starts each repetition where the last one ended
  (**Step**), or adds up the animation as a running total (**Integrate**, live only).
- The result is keyframes, or a live expression (Shift, or the page option) that follows the
  markers when you move them. An offset, stopping at the next marker, replacing keys in each
  copy's range and a bounce for live output are under **More options**.

**Stagger** offsets the selected layers, or keyframes, in time.

<p align="center"><img src="docs/images/stagger.svg" alt="Diagram: in-points start one interval apart; out-points chain with an overlap; the graph mode spreads start times along a curve" width="100%"></p>

Order (top, bottom or the order you picked), direction, groups that move together, a random
order you can repeat with a seed, and recipes you can save as presets.

**Vertex Nulls** puts a null on every point of the selected shape paths or masks, parented to
the layer, so each point goes wherever its null goes, curve handles and all. Animate the nulls,
or parent other layers to them. **Release** (Alt-click, or the button on its page) deletes the
nulls and keeps the shape; if the nulls moved, their motion becomes path keyframes.

- Select shape layers, layers with masks, or single paths in the timeline. Rectangles, ellipses
  and stars have no points yet: right-click one and choose **Convert To Bezier Path** first.
- The nulls are named after the layer and point ("Blob · Point 1"). Renaming them with Sahaj's
  **Rename** keeps the paths following them.

**Loop** puts a live loop on the selected properties, or on every animated property of the
selected layers: **Cycle**, **Ping-pong**, **Offset** (each repeat carries on from the last) or
**Continue**, after the last keyframe, before the first, or both. **Wiggle** shakes the selected
properties, or the Position of the selected layers, on top of their animation: frequency,
amount, X or Y only, a seed and a seamless loop. It adds Frequency and Amount sliders to the
layer, so the wiggle can be changed or animated there (fade it in, for example). Alt-click
either tool to remove what it added.

<p align="center"><img src="docs/images/motion.png" alt="Beat Markers, Wiggle with its options, Counter, and Connect Layers" width="100%"></p>

**Beat Markers** puts a marker named Beat where each beat of the selected music starts, over the
work area, on the layer or in the composition. **Sensitivity** finds quieter beats, and
**Shortest gap** keeps the stronger of two beats that come too close. Run Marker Motion next to
play an animation on every beat.

<p align="center"><img src="docs/images/text.png" alt="Textify's page with its preview, looks and effects, its timing and extras, and Split Text" width="100%"></p>

**Textify** animates the selected text layers in and out one letter, word or line at a time.
Pick a look (Pop, Rise, Slide, Blur in, Flip, Scramble and more) or **Random**, or click the
effects each piece comes **In** and goes **Out** with: Opacity, Scale, X and Y Position,
Rotation, X and Y Rotation in 3D, Blur, Tracking, Skew, Color, Scramble and more. **Mirror** gives
Out the same effects as In, so the text leaves the way it came in. The preview at the top plays
the look on sample text as you change it. The pieces go left to right, right to left, from the
middle out or at random, a **Stagger** apart, and settle with a **Speed** and an optional
**Bounce**. Two text animators hold the look, timed from the layer's in and out points, so
trimming the layer retimes it, and the Stagger, Speed and Bounce sliders under Effects change or
animate it without Sahaj. **Untextify** (or Alt-click) takes it off. The extras
work on any layer: **RGB split** (red, green and blue copies that drift apart, from a control
null), **Reflection**, **Shadow**, and **Clip to box**, which puts the layer in a composition its
own size so text can slide in from out of view.

**Split Text** turns each letter, word or line of the selected text layers into its own text
layer, exactly where it was, with the same font, style, effects and keyframes; the original is
hidden. **Counter** makes text layers count from one number to another from the current time,
with decimals, a thousands separator, text before and after, and an ease into the last number.
The count is a keyed slider on the layer, so it can be retimed there.

**Connect Layers** draws a line (or a curve, or spokes from the first layer) through the
selected layers in the order you picked them, and it stays attached as they move; it can close
the loop, and Trim Paths can draw it on. **Follow Path** sends the selected layers along the mask
or shape path of the layer you pick last, driven by a Follow Path slider over the work area, and
can turn them with the path; **Release** bakes the motion into keyframes. **Parent to Null** adds
one null in the middle of the selected layers and parents them to it, without moving anything.

### Easing

<p align="center"><img src="docs/images/easing.png" alt="The Easing board, the cubic curve editor, the Speed tab with sliders, and Inertia with its preview" width="100%"></p>

- **Ease, Ease In, Ease Out, Linear, Hold** with one click; a tile's tooltip lists its variants
  (Alt, Shift).
- **Curve:** drag the handles of a cubic curve. It is converted for each segment into After
  Effects' speed and influence, so one curve fits keys of any distance and duration.
- **Influence:** exact influence per side, the same on both sides with one switch.
- **Speed:** a speed graph with sliders for speed and influence on each side. The speed sliders
  scale to the selected segment; type any value in the box beside a slider.
- **Inertia** and **Bounce:** where a move stops at a keyframe, carry it on and swing it back like
  a spring, or bounce it back off the keyframe like a ball. They are written as keyframes you can
  edit, or as a live expression; the page previews the curve and where the keyframes go.
- **Copy / Paste Ease** (the curve, influence, speed or both), the **Ease Library** of built-in
  and saved curves, **Previous / Next Keys** to walk a timeline, and **Key Clean** to remove
  keyframes the animation does not need.

### Layout

<p align="center"><img src="docs/images/layout.png" alt="The Layout board with folded sections, Arrange, and Grids with a golden spiral" width="100%"></p>

- **Align** to the composition, the selection or the first or last layer you picked, on any
  edge, center, or in depth; **Distribute** evenly or by a set gap.
- **Arrange** in rows or columns: a count per row, as many as fit, or as many as a size allows.
- **Grids:** guides for thirds, the golden ratio and spiral, diagonals, columns, rows, safe
  margins and more, drawn into one locked guide layer that never renders. Ctrl-click combines
  them.
- **Anchor** points on a 3 x 3 grid, for each layer or the whole selection; **Flip** that mirrors
  the animation too. All of them measure what you see (strokes, masks and text animators as you
  choose).

### Color

<p align="center"><img src="docs/images/color.png" alt="The Color board, a palette, and Harmonies" width="100%"></p>

- **Palettes** apply colors as links: edit a swatch and every linked color in the project
  follows. Links are ordinary expressions, so the project still works where Sahaj is not
  installed.
- **Extract** the colors of layers, build **Harmonies** in OKLCH, **Randomize**, **Cycle** or
  **Swap** colors, **Switch Palette** to try a scene in another palette, **Replace** a color in the
  selection, the composition or the project, and **Adjust** hue, saturation and brightness.
- Palettes import and export Adobe `.ase` swatch files.

### Project

<p align="center"><img src="docs/images/project.png" alt="The Project board, Rename with a pattern and its preview, and Focus Groups" width="100%"></p>

- **Sort Project** into folders by kind, **Rename** layers or project items with patterns
  (`[name]-[index]`) or find and replace, with a preview; expressions that refer to the old names
  are updated. **Split Shapes** gives each group of a shape layer its own layer, in place.
- **Composition** settings, **Crop to Layers**, **Decompose** a precomp back into its parent,
  **Copy Comp** with its precomps; work area, trims and frame-snap stepping.
- **Focus Groups** isolate sets of layers in the viewer, the timeline or both, and **Unfocus**
  puts back exactly what changed, even after the project is saved and reopened.

### Search, Customize and Sahaj Mini

<p align="center"><img src="docs/images/customize.png" alt="Search results for ease, the Customize preferences, and the Favorites list" width="100%"></p>

- **Ctrl/Cmd+K** (or the magnifier) finds any tool by name or by what it does; Enter runs or
  opens it.
- **Customize:** what the panel opens on, tool names, density, the time unit (frames or seconds),
  tooltips, asking before deleting; favorites; the order and visibility of tools per category;
  your own `.jsx` / `.jsxbin` scripts as tools; and a backup of everything in one file.
- **Sahaj Mini** shows your favorites as a slim bar to dock beside the timeline. It lays itself
  out in a row or a column to fit.

<p align="center"><img src="docs/images/mini.png" alt="Sahaj Mini as a slim horizontal bar of favorite tools" width="60%"></p>

## How it works

<p align="center"><img src="docs/images/calm.png" alt="A page with its More options folded and a 1 changed badge, the same page unfolded, and a board with N more tiles" width="100%"></p>

- **Click** a tool to run it with its current settings. The small arrow on a tile opens its
  settings page; tools that need settings open their page on click.
- **Modifier keys** (Alt, Shift, Ctrl/Cmd) give a tool's variants; its tooltip lists them.
- **Main choices first.** A page shows what most people change. **More options** holds the rest;
  while it is closed it says how many of those settings you have changed, so nothing applies
  unseen. An **(i)** mark explains the setting beside it.
- **N more.** Each board shows its main tools first; the tile at the end of a section shows the
  others. Search, Favorites and Customize always list every tool.
- **One undo step** per action, named `Sahaj: <tool>`.
- **Reports.** Every action says what it changed and warns about what it left alone and why.
- **Presets** on every page with reusable settings: built-in ones, and your own to save, rename,
  overwrite, import and export.

### Where things are kept

- **Settings, presets and palettes:** plain JSON files in `%APPDATA%\Sahaj` (Windows) or
  `~/Library/Application Support/Sahaj` (macOS), shared by both panels.
  **Customize > Panel > Backup** writes them all to one file you can move to another computer.
- **In your project:** live palettes are a composition named `Sahaj Palettes`, guide grids are one
  locked guide layer named `Sahaj Grids`, and focus groups are stored in the project's metadata.

## Troubleshooting

<details>
<summary><b>Sahaj is not in Window > Extensions</b></summary>

- Check the After Effects version: Sahaj needs 2023 (23.0) or later.
- Quit After Effects completely and start it again after installing.
- Run the installer again: it also sets `PlayerDebugMode`, without which After Effects ignores
  extensions that do not come from Adobe Exchange.
- Check that the folder `dev.sahaj.ae` is in the extensions folder listed under
  [Other ways to install](#install), with a `CSXS\manifest.xml` inside.

</details>

<details>
<summary><b>The panel opens but stays empty</b></summary>

Close the panel and open it again from **Window > Extensions**. If it stays empty, reinstall.
Developers can open the panel's DevTools with a development build (see [Development](#development)).

</details>

<details>
<summary><b>A tool is greyed out, or says "Open a composition"</b></summary>

The line under the tabs says what Sahaj sees. Most tools need an open composition and a selection
(layers, keyframes or properties); the tool's page says what it needs.

</details>

<details>
<summary><b>Windows or macOS blocks the installer</b></summary>

- Windows: "Windows protected your PC" > **More info** > **Run anyway**.
- macOS: right-click **Install Sahaj.command** > **Open**. If macOS still refuses, open
  **System Settings > Privacy & Security** and click **Open Anyway**.

</details>

<details>
<summary><b>Settings look wrong, or a page misbehaves</b></summary>

**Customize > Panel > Backup > Reset** puts favorites, hidden tools, tool order and display
options back to their defaults; your scripts and presets are kept. To start completely fresh,
quit After Effects and delete the settings folder (see
[Where things are kept](#where-things-are-kept)); export a backup first to keep your presets.

</details>

## Development

**Needs:** Node.js 22.18 or later; After Effects 2023 or later to run it.

```sh
npm install
npm run install:dev   # build, copy into your CEP extensions folder, enable PlayerDebugMode
npm run preview       # or: both panels in a browser with a simulated After Effects
```

After `install:dev`, restart After Effects and open **Window > Extensions > Sahaj**.

| Command | What it does |
|---|---|
| `npm run build` | Release build into `dist/dev.sahaj.ae` |
| `npm run build:dev` | Readable bundles, source maps and DevTools (`localhost:8095` for Sahaj, `8096` for Sahaj Mini) |
| `npm run install:dev` | Development build, installed into After Effects |
| `npm run preview` | The panels in a browser with a simulated host, rebuilt and reloaded on every change (`-- --port N`, `-- --open`) |
| `npm run check` | Type checks: the panel, the host (against ES3 and the After Effects types) and the tests |
| `npm test` | Unit tests of the shared planning code and the panel's pure helpers |
| `npm run test:ae` | Integration tests inside a separate After Effects instance ([VERIFICATION.md](docs/VERIFICATION.md)) |
| `npm run verify` | `check`, `test` and `build` in one go |
| `npm run screenshots` | Regenerates the images in `docs/images` from the simulated host |
| `npm run package` | Signed `.zxp` and the download with installers ([RELEASING.md](docs/RELEASING.md)) |

### Architecture

```mermaid
flowchart LR
  subgraph Panels["Sahaj and Sahaj Mini (Preact, in CEP's Chromium)"]
    UI["Boards and pages"] --> Client["Typed client: call(method, args)"]
  end
  subgraph AE["After Effects (ExtendScript, ES3)"]
    Router["SahajHost router: one undo step per call"] --> Handlers["Feature handlers"]
    Handlers --> Project[("Project, compositions, layers, keyframes")]
  end
  Client -- "evalScript, JSON" --> Router
  Router -- "ok, data, warnings / error" --> Client
  Core["src/core: pure planning code"] -.-> Panels
  Core -.-> AE
  Core -.-> Tests["Unit tests"]
```

The host is TypeScript compiled to one ES3 script, and the build stops if anything ExtendScript
cannot run slips into it:

```mermaid
flowchart LR
  H["src/host (TypeScript)"] --> B["esbuild bundle"] --> L["TypeScript lowers to ES3"] --> C["ES3 parse and API scan"] --> J["host/sahaj.jsx"]
  P["src/panel (Preact)"] --> E["esbuild, Chrome 88"] --> W["panel/*.js, *.css"]
  J --> D["dist/dev.sahaj.ae"]
  W --> D
  D --> S["ZXPSignCmd: sign and verify"] --> Z["Sahaj-x.y.z.zxp and .zip"]
```

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): the typed API, the build, and how to add a
tool.

### Repository

```
src/core      Pure, ES3-safe planning code shared by the host, the panel and the unit tests
src/host      The After Effects side (TypeScript compiled to one ES3 ExtendScript file)
src/shared    The typed host API both sides are checked against
src/panel     The panels (Preact): shell, state, UI components and one folder per feature
cep           Extension manifest template
tools         Build, preview, screenshot and packaging scripts; tools/share holds the installers
tests         Unit tests, After Effects cases and the test harness
docs          Architecture, spec notes, verification, releasing, research and the README images
```

## Documentation

- [CHANGELOG.md](CHANGELOG.md): what each version brings.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the panel and After Effects talk, the build,
  and how to add a tool.
- [docs/SPEC-NOTES.md](docs/SPEC-NOTES.md): decisions taken where the specification left room,
  limits, and the After Effects behaviour the code works around.
- [docs/VERIFICATION.md](docs/VERIFICATION.md): what is tested and how to run it.
- [docs/RELEASING.md](docs/RELEASING.md): signing, packaging and publishing a version.
- [docs/research](docs/research): reference research per feature, separating confirmed behaviour
  from assumptions.

## Contributing

Sahaj is open source, and improvements are welcome: bug reports, fixes, new tools and clearer
docs. [CONTRIBUTING.md](CONTRIBUTING.md) covers the setup, the checks a change needs, and the few
rules that keep the panel calm and safe.

## License

Sahaj is made by **Haneesh Raj Banisetti** and released under the [MIT License](LICENSE). You may
use it, change it, share it and build on it, including in commercial work, as long as the
copyright notice and the license text stay with every copy. That way the credit travels with the
code. If you release something based on Sahaj, a line such as "Based on Sahaj by Haneesh Raj
Banisetti" is appreciated.

Sahaj includes [Preact](https://preactjs.com) and Preact Signals, both under the MIT License.
Their notices ship inside the extension, in `THIRD-PARTY-NOTICES.txt`.

Adobe and After Effects are trademarks of Adobe Inc. Sahaj is an independent project, not made or
endorsed by Adobe.
