// After Effects integration tests (development only).
//
//   node tests/ae/run.mjs [--only name,name] [--timeout 900] [--keep]
//
// Builds the host script, then runs every case in tests/ae/cases/*.jsx inside a separate After
// Effects instance through tests/harness (an After Effects you have open is never touched).
// Each case returns what After Effects ended up with; the expectations are below.
// Needs After Effects 2025 (or SAHAJ_AE_EXE) and PlayerDebugMode for CSXS.12.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildHost } from '../../tools/build.mjs';
import { EXPECT } from './expect.mjs';
import { writeBeatsWav } from './make-wav.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : def;
};
const only = opt('only', '').split(',').filter(Boolean);
const out = path.join(root, 'target', 'ae-test');
const harnessDir = path.join(root, 'target', 'harness');
const fwd = (p) => p.replace(/\\/g, '/');

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const hostFile = path.join(out, 'sahaj.jsx');
fs.writeFileSync(hostFile, await buildHost());

// Files the cases need: test audio, and where it is.
const wav = path.join(out, 'beats.wav');
writeBeatsWav(wav);
const pathsFile = path.join(out, 'paths.jsx');
fs.writeFileSync(pathsFile, 'var SAHAJ_TEST_AUDIO = ' + JSON.stringify(fwd(wav)) + ';\n');

const caseFiles = fs.readdirSync(path.join(root, 'tests/ae/cases')).filter((f) => f.endsWith('.jsx')).sort();
const names = Object.keys(EXPECT).filter((n) => !only.length || only.some((o) => n === o || n.startsWith(o + '.')));
const jobs = [
  {
    id: 'load',
    load: [hostFile, pathsFile, path.join(root, 'tests/ae/fixtures.jsx'), ...caseFiles.map((f) => path.join(root, 'tests/ae/cases', f))].map(fwd),
    call: 'sahajTestInit',
  },
  ...names.map((n) => ({ id: n, call: 'sahajTest', args: [n], timeoutMs: 120000 })),
  { quit: true },
];
const jobsFile = path.join(out, 'jobs.json');
fs.writeFileSync(jobsFile, JSON.stringify(jobs, null, 1));

execFileSync(process.execPath, [path.join(root, 'tests/harness/run.mjs'), '--app', 'AEFT', '--jobs', jobsFile, '--dir', harnessDir, '--multi', '--timeout', opt('timeout', '900'), ...(args.includes('--keep') ? ['--keep'] : [])], {
  cwd: root,
  stdio: 'inherit',
});

function result(id) {
  const f = path.join(harnessDir, `result-AEFT-${id}.json`);
  if (!fs.existsSync(f)) return { missing: true };
  const r = JSON.parse(fs.readFileSync(f, 'utf8'));
  try {
    return JSON.parse(r.result);
  } catch {
    return { unparsable: r.result };
  }
}

const load = result('load');
let failed = 0;
if (load.host !== 'object') {
  console.log('FAIL load: SahajHost was not defined', JSON.stringify(load).slice(0, 400));
  process.exit(1);
}
console.log('host loaded:', load.info);
for (const n of names) {
  const r = result(n);
  try {
    if (r.missing) throw new Error('no result (After Effects did not finish this case)');
    if (r.error) throw new Error('case threw: ' + r.error + (r.line ? ' (line ' + r.line + ')' : ''));
    EXPECT[n](r, assert);
    console.log('ok   ' + n);
  } catch (e) {
    failed++;
    console.log('FAIL ' + n + ': ' + (e.message || e).split('\n').slice(0, 12).join('\n     '));
    fs.writeFileSync(path.join(out, n + '.json'), JSON.stringify(r, null, 1));
  }
}
console.log(`${names.length - failed}/${names.length} passed` + (failed ? ` (details in ${fwd(path.relative(root, out))})` : ''));
process.exit(failed ? 1 : 0);
