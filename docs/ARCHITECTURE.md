# Architecture

Sahaj is a CEP extension with two panels (Sahaj and Sahaj Mini) and one After Effects host
script. The panels are a Preact app running in CEP's Chromium; the host script runs in After
Effects' ExtendScript engine (ECMAScript 3). Both are written in TypeScript, and one typed API
sits between them.

```
 Panel (Preact, CEP Chromium)                        After Effects (ExtendScript, ES3)
 ┌──────────────────────────────┐                    ┌──────────────────────────────┐
 │ tool tile / page             │                    │ SahajHost.call(method, args) │
 │   └ actions.run(method,args) │  evalScript string │   └ router: handler for      │
 │       └ client.call ─────────┼───────────────────►│     method, in one undo step │
 │           (typed, queued)    │◄───────────────────┼── JSON HostResponse          │
 │ notifications, context       │   JSON string      │     {ok, data, warnings} or  │
 └──────────────────────────────┘                    │     {ok:false, error}        │
                                                     └──────────────────────────────┘
          src/core: pure planning code, compiled into both sides and unit tested
```

## The typed API (`src/shared/api`)

Each feature declares its slice of the API in `src/shared/api/<feature>.ts`, as
`method name -> { args, result }`; `index.ts` joins them into `HostApi`. The panel's `call()` and
the host's `handle()` are both typed from it, so a method cannot be called with the wrong arguments,
registered with the wrong handler, or have its result misread.

A response is `{ ok: true, data, warnings? }` or `{ ok: false, error: { code, message, detail? } }`.
Error codes: `NO_PROJECT`, `NO_COMP`, `NO_SELECTION`, `INVALID_SELECTION`, `INVALID_ARGS`,
`NOT_FOUND`, `UNSUPPORTED`, `UNKNOWN_METHOD`, `SCRIPT_ERROR`, `INTERNAL`. Messages are written for
the user (they are shown as they are). Warnings travel with a successful result, so a partial
success says what was left alone and why.

## Host (`src/host`)

- `main.ts` defines the single global, `SahajHost` (every extension's scripts share one engine in
  After Effects), and registers the features.
- `runtime/`: the router (`handle`, dispatch, warnings), errors (`fail(code, message)` throws a
  tagged plain object, which the router turns into an error response), a JSON serializer
  (ExtendScript has no `JSON`; output is ASCII-only so it survives CEP's string bridge), and small
  ES3 helpers (no `Array#map`/`filter`/`indexOf` or `Object.keys` in ExtendScript; built-in
  prototypes are never patched, because that would leak into other extensions).
- `ae/`: After Effects helpers shared by features: selection and comp access, layer transforms and
  bounds in composition space, keyframe snapshots (read a keyframe completely and write it back
  anywhere), property walking, property paths, and applying the expression reference rewriting
  (from `src/core/expressions.ts`) to a project.
- `features/`: one module per feature. Every change runs inside `undoable(name, fn)`, which makes
  one undo step named `Sahaj: <name>` and closes it whatever happens.

Arguments reach the host as object literals inside the evaluated call; the host never parses JSON.

## Shared planning code (`src/core`)

Everything that can be computed without After Effects lives here as pure functions: stagger order
and timing, ease conversion (curve to speed and influence and back), marker motion plans and
expressions, layout planning over boxes, matrices and bounds, guide grids as paths, color math
(HSB, OKLCH, harmonies, perceptual distance), ASE files, rename patterns, rewriting expression
references after a rename, focus plans, the Vertex Nulls geometry, rig expression and bake
plan, and the 1.2 tools' expressions and math: loop and wiggle, the overshoot curve and the
keyframes that draw it, beat finding, number formatting for Counter, the Connect Layers and
Follow Path expressions, splitting text into pieces, and Textify's settle curve, the timing
expressions of its text animators, its looks and its preview.
The host and the panel import the same code (the panel to preview, the host to apply), and the
unit tests cover it. Anything the host imports must stay ES3-safe: plain loops, no ES5 array
methods, no getters, no regex features ExtendScript lacks. `tsconfig.host.json` type-checks every
file the host imports against an ES3 library.

## Panel (`src/panel`)

- `app/`: the shell. `registry.ts` lists every category and tool (features contribute their tool
  lists; the user's scripts become tools too). The tool board, tiles, search, navigation (a stack of
  open pages per category) and `actions.ts` (runs host commands and turns every result, warning and
  error into the same kind of notification) all read from that registry.
- `state/`: the active comp and selection (`context.ts`, refreshed while the pointer is over the
  panel and after every command; CEP has no selection event for After Effects, and polling only
  while the user is here leaves the script engine alone the rest of the time), settings,
  per-feature last-used configuration, presets, toasts, and `storage.ts` (JSON files in the
  user's application data folder; `localStorage` in a browser preview). Palettes are the Color feature's
  presets (`presets/palettes.json`), so they load, save, import and export like any other preset.
- `ui/`: the component kit: Page, Section, Field, Note, HelpTip, More, Button, IconButton,
  Segmented, Toggle, Check, NumberField, Select, Slider, PresetBar, BezierEditor, Popover, Dialog,
  ReorderList, Tooltip, Toasts.
- **Calm by default.** A page shows its main settings; the rest go in `<More id changed>`, a fold
  that remembers whether it was opened (`settings.expanded`) and, while closed, shows how many of
  its settings differ from the feature's defaults (`changedCount` in `state/merge.ts`, against
  the `*_DEFAULTS` a feature's `config.ts` exports). Explanations go in `<HelpTip>` (or a
  Section's `help`), not in paragraphs. On the boards, a tool marked `more: true` waits behind its
  section's "N more" tile (`app/fold.ts` decides, and folds only two or more tools); search,
  Favorites and Customize ignore the flag.
- `host/`: `cep.ts` (a typed wrapper over CEP's built-in `__adobe_cep__`; no CSInterface.js),
  `client.ts` (typed, serialized calls: After Effects runs one script at a time, and a queue keeps
  a long operation from interleaving with context polling) and `mock.ts` (a simulated host used
  outside After Effects, by `npm run preview` and the screenshot runs).
- `features/<name>/`: `index.ts` (the feature's tools), pages, `config.ts` (defaults and
  persisted state) and `actions.ts` (what the tools call).
- `main.tsx` and `mini.tsx` start the two panels; they share settings and favourites.

## Build (`tools/build.mjs`)

Host: esbuild bundles `src/host` into one file; TypeScript lowers it to ES3 with two transformers
that parenthesize nested conditionals and mixed `||`/`&&` (and `??`, `|`, `^`, `&`), because
ExtendScript evaluates both left to right. The result is parsed by acorn as ES3 and scanned for
APIs ExtendScript lacks; the build fails on either. Output: `host/sahaj.jsx`.

Panel: esbuild bundles `main.tsx` and `mini.tsx` with their CSS, for CEP 11's Chromium 88. The manifest is generated from
`cep/manifest.template.xml` (both panels, After Effects 23.0 and later, CSXS 11). `--dev` keeps the
bundles readable and adds a `.debug` file for DevTools; `--install` copies the build into the CEP
extensions folder and turns on `PlayerDebugMode`.

Licenses: the build copies `LICENSE` into the extension and writes `THIRD-PARTY-NOTICES.txt` with
the license of every npm package the bundles took in, read from esbuild's metafiles; it stops if a
bundled package has no license file. The minified bundles drop comments, so each output starts
with a one-line copyright banner instead.

Two more scripts sit beside it: `tools/screenshots.mjs` (`npm run screenshots`) captures the
panels on the simulated host in headless Chrome and lays out the README images, and
`tools/package.mjs` (`npm run package`) signs a release build into a `.zxp` and zips it with
the installers in `tools/share` ([RELEASING.md](RELEASING.md)).

## Adding a tool

1. Declare its method in `src/shared/api/<feature>.ts`.
2. Put the computation that does not need After Effects in `src/core` (ES3-safe) with unit tests.
3. Implement the handler in `src/host/features/<feature>.ts` with `handle()`, inside `undoable()`;
   use `fail()` for errors the user can fix and `warn()` for what was skipped.
4. Add the tool to `src/panel/features/<feature>/index.ts` (id, section, title, one-sentence
   description, icon, `run` and/or `page`, modifier hints, search keywords; `more: true` if it
   is secondary on its board). On its page, keep the main settings visible and put the rest in
   `<More>`.
5. Add a mock answer in `src/panel/host/mock.ts`, so the page works in the preview.
6. Add an After Effects case in `tests/ae/cases/<feature>.jsx` and its expectation in
   `tests/ae/expect.mjs`.
