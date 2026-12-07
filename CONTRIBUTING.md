# Contributing to Sahaj

Sahaj is open source, and anyone is welcome to make it better: report a problem, fix a bug,
add a tool, or make the docs clearer.

## License and credit

Sahaj is by Haneesh Raj Banisetti and is released under the [MIT License](LICENSE). By sending a
change, you agree that it is released under the same license. Keep the copyright notice in
`LICENSE` as it is; it is how the credit travels with every copy and every fork.

## Reporting a problem

Open an issue and include:

- what you did, what you expected, and what happened instead;
- your After Effects version and your operating system;
- the Sahaj version (shown at the bottom of **Customize**);
- the message Sahaj showed, if it showed one.

A small project file that shows the problem helps most.

## Setting up

You need Node.js 22.18 or later. To run the panel inside After Effects you need After Effects
2023 or later.

```sh
npm install
npm run preview       # both panels in a browser, with a simulated After Effects
npm run install:dev   # or: build and install into After Effects, then restart it
```

`npm run build:dev` keeps the bundles readable and turns on DevTools at `localhost:8095` (Sahaj)
and `localhost:8096` (Sahaj Mini). The README's [Development](README.md#development) section
lists every command, and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the panel and
After Effects talk, how the build works, and how to add a tool step by step.

## Before you send a change

- `npm run verify` passes. It runs the type checks (the panel, the host against ES3 and the
  After Effects types, and the tests), the unit tests and the build.
- If you changed `src/host` or `src/core`, `npm run test:ae` passes. It runs real cases in a
  separate After Effects instance; [docs/VERIFICATION.md](docs/VERIFICATION.md) explains how.
- If you changed the interface, run `npm run screenshots` and look at the images in
  `docs/images`.
- Describe the change in [CHANGELOG.md](CHANGELOG.md), in an "Unreleased" section at the top.
- Keep each pull request to one change. Say what it changes for the person using Sahaj, and how
  you checked it.

## The rules that keep Sahaj effortless

- **One undo step per action.** Host handlers run inside `undoable()`, so a single Ctrl+Z puts
  everything back.
- **Say what happened.** Return what changed. Use `warn()` for what was left alone and why, and
  `fail()` with a message the user can act on.
- **Calm by default.** A page opens with its main choices and puts the rest in `<More>`. A
  secondary tool gets `more: true`, which folds it behind "N more" on its board. Longer
  explanations go in an info mark (`HelpTip`), not on the page.
- **Ask before deleting.** Anything that removes items from a project goes through
  `confirmRemoval()`, which respects the user's "Ask before deleting things" setting.
- **Projects open without Sahaj.** Anything Sahaj writes into a project, such as expressions,
  must keep working when Sahaj is not installed.
- **The host is ES3.** Host code is TypeScript, but what reaches After Effects is ExtendScript
  (ES3). There is no `JSON` object, `Object.keys`, `Array.isArray`, `Map` or `Promise` there, and
  the build stops if one slips in. Put logic that does not need After Effects in `src/core`, where
  it is unit tested.
- **Write for motion designers.** Use short, plain sentences, and name things the way After
  Effects does.
