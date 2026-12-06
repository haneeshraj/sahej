# Test harness (development only)

Runs jobs inside a real After Effects (or Illustrator) and collects what they return. Used by
`tests/ae/run.mjs`; nothing here ships with Sahaj.

```
node tests/harness/run.mjs --app AEFT --jobs jobs.json --dir outDir
                           [--install <extDir> ...] [--keep] [--timeout 900] [--no-server] [--multi]
```

1. `run.mjs` installs the harness extension (`cep/`) and any extensions passed with `--install`,
   starts `devserver.mjs`, and launches the app with its working directory set to `outDir`.
   `--multi` starts a separate After Effects instance (`-m`), so an After Effects you have open is
   never touched.
2. The harness extension starts with the app (hidden), asks the server for jobs (`GET /jobs?app=AEFT`), runs each
   job's script in the app and posts the result (`POST /result`), which is written to
   `outDir/result-<app>-<id>.json`. Logs go to `outDir/log.jsonl`.
3. The last job closes the project without saving and quits the app (or `run.mjs` closes it at
   the timeout); then the installed extensions are removed again.

`devserver.mjs` binds 127.0.0.1 only. `dismiss-dialogs.ps1` clicks Continue on the startup prompts
After Effects shows after a test instance was force-closed (the "Crash Repair Options" dialog is
drawn by After Effects itself, so it is read with Windows OCR). `list-windows.ps1` logs one
process's windows, for debugging those prompts.

Requirements: `PlayerDebugMode` set for the app's CSXS version (unsigned extensions), and the app's
path, by default After Effects 2025, or `SAHAJ_AE_EXE`.
