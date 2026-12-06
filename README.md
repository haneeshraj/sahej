# Sahaj

**Make it effortless.** A motion design toolkit for Adobe After Effects: 74 tools in one dockable
panel, presets wherever a setting is worth keeping, a slim favourites bar (Sahaj Mini), and your
own scripts as tools.

## What is inside

| Category | Tools |
|---|---|
| **Animate** | Marker Motion (Copier, Grow) · Stagger · Stagger Graph |
| **Easing** | Ease · Ease In · Ease Out · Linear · Hold · Cubic Graph · Influence · Speed Graph · Ease Library · Copy Ease · Paste Ease · Previous Keys · Next Keys · Key Clean |
| **Layout** | Align · Distribute H / V · Arrange · Grids · Remove Grids · Anchor · Center Anchor · Average Anchor · Anchor to First / Last · Flip Horizontal / Vertical / Both |
| **Color** | Palette · Extract · Harmonies · Live Link · Randomize · Cycle · Swap · Link · Unlink · Switch Palette · Select Linked · Replace · Adjust |
| **Project** | Sort Project · Rename · Reverse Order · Grab · Trash · Composition · Crop to Layers · Decompose · Copy Comp · Work Area · Trim Comp · Trim Layers · Step Back / Forward · Focus Groups (Focus to Group, Unfocus, Create, Add, Drop, Focus Viewer / Timeline / Both, Select, Visibility, Lock, Shy, Grab, Label) |
| **Customize** | Panel preferences · Favourites · tool order and visibility per category · backup to one file · your own `.jsx` / `.jsxbin` scripts |

How every tool behaves:

- **Click** runs it with its current settings. Tools with settings show a chevron that opens their
  page; tools that only make sense with settings open their page on click.
- **Modifier keys** (Alt, Shift, Ctrl/Cmd) give variants, listed in each tool's tooltip.
- **One undo step** per action, named `Sahaj: <tool>`.
- **Reports**: every action says what it changed, and warns about what it left alone and why.
- **Search** with Ctrl/Cmd+K finds any tool by name or by what it does; Enter runs or opens it.
- **Presets** (built-in and your own: load, save, rename, overwrite, delete, import, export) on
  every page with reusable settings.

## Requirements

- After Effects 2023 (23.0) or later. Tested on After Effects 2025 (25.5) on Windows.
- Node.js 22.18 or later, to build.

## Install for development

```sh
npm install
npm run install:dev
```

This builds the extension, copies it into your CEP extensions folder and turns on
`PlayerDebugMode` (loading unsigned extensions) for CSXS 11 and 12. Restart After Effects, then
open **Window > Extensions > Sahaj** (and **Sahaj Mini**, the favourites bar).

The build is unsigned. To hand it to other people, package and sign it as a `.zxp` with Adobe's
ZXPSignCmd.

## Commands

| Command | What it does |
|---|---|
| `npm run build` | Builds the extension into `dist/dev.sahaj.ae` |
| `npm run build:dev` | Same, with readable bundles, source maps and DevTools (`localhost:8095` for Sahaj, `8096` for Sahaj Mini) |
| `npm run install:dev` | Development build, installed into After Effects (see above) |
| `npm run preview` | The panels in a browser with a simulated After Effects, rebuilt and reloaded on every change (`-- --port N`, `-- --open`) |
| `npm run check` | Type-checks the panel and the host (the host against ES3 and the After Effects types) |
| `npm test` | Unit tests of the shared planning code |
| `npm run test:ae` | Integration tests inside a separate After Effects instance (see [docs/VERIFICATION.md](docs/VERIFICATION.md)) |
| `npm run verify` | `check`, `test` and `build` in one go |

## Where things are kept

- **Settings, presets and palettes**: plain JSON files in `%APPDATA%\Sahaj` (Windows) or
  `~/Library/Application Support/Sahaj` (macOS), shared by both panels. Customize > Backup writes
  them all to one file you can move to another computer.
- **In your project**: live palettes are a composition named `Sahaj Palettes` (linked colors are
  ordinary expressions, so the project still works where Sahaj is not installed); guide grids are
  one locked guide layer, `Sahaj Grids`; focus groups are stored in the project's metadata.

## Repository

```
src/core      Pure, ES3-safe planning code shared by the host, the panel and the unit tests
src/host      The After Effects side (TypeScript compiled to one ES3 ExtendScript file)
src/shared    The typed host API both sides are checked against
src/panel     The panels (Preact): shell, state, UI components and one folder per feature
cep           Extension manifest template
tools         Build and preview scripts
tests         Unit tests, After Effects cases and the test harness
docs          Architecture, spec notes, verification and research
```

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the panel and After Effects talk, the build,
  and how to add a tool.
- [docs/SPEC-NOTES.md](docs/SPEC-NOTES.md): decisions taken where the specification left room,
  limits, and the After Effects behaviour the code works around.
- [docs/VERIFICATION.md](docs/VERIFICATION.md): what is tested and how to run it.
- [docs/research](docs/research): reference research per feature, separating confirmed behaviour
  from assumptions.

Sahaj is by Haneesh Raj Banisetti.
