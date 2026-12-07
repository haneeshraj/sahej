// Packages Sahaj for release: a signed .zxp, and a download with one-click installers.
//
//   npm run package -- --self-signed        testing certificate, created once in .tools/certs
//   npm run package -- --cert my.p12        your own certificate; its password is read from
//                                           the SAHAJ_CERT_PASSWORD environment variable
//   options: --tsa <url>    timestamp the signature (without one, the signature stops validating
//                           when the certificate expires; see docs/RELEASING.md for the caveat)
//            --skip-build   package what is already in dist/dev.sahaj.ae (must be a release build)
//
// Needs Adobe's ZXPSignCmd: set ZXPSIGNCMD to its path, or put it anywhere under
// .tools/zxpsigncmd/ (docs/RELEASING.md says where to get it).
//
// Output in release/:
//   Sahaj-<version>.zxp   the signed extension (for ZXP installers, or the scripts below)
//   Sahaj-<version>.zip   the download: the .zxp, "Install Sahaj" for Windows and macOS,
//                         "Uninstall Sahaj", READ ME FIRST.txt and LICENSE.txt
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeZip } from './zip.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : undefined;
};
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = pkg.version;
const BUNDLE_ID = 'dev.sahaj.ae';
const ext = path.join(root, 'dist', BUNDLE_ID);
const outDir = path.join(root, 'release');

function fail(msg) {
  console.error('package: ' + msg);
  process.exit(1);
}

function findSigner() {
  if (process.env.ZXPSIGNCMD) {
    if (!fs.existsSync(process.env.ZXPSIGNCMD)) fail(`ZXPSIGNCMD points to a missing file: ${process.env.ZXPSIGNCMD}`);
    return process.env.ZXPSIGNCMD;
  }
  const base = path.join(root, '.tools', 'zxpsigncmd');
  const name = process.platform === 'win32' ? 'ZXPSignCmd.exe' : 'ZXPSignCmd';
  const walk = (d) => {
    if (!fs.existsSync(d)) return null;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        const f = walk(p);
        if (f) return f;
      } else if (e.name === name) return p;
    }
    return null;
  };
  return walk(base) || fail(`ZXPSignCmd not found. Set ZXPSIGNCMD, or put ${name} under ${path.relative(root, base)} (see docs/RELEASING.md).`);
}

const signer = findSigner();

/** Run ZXPSignCmd. Errors never echo the arguments: they hold the certificate password. */
function sign(a) {
  try {
    return execFileSync(signer, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (e) {
    const code = e.status == null ? 'none' : e.status > 0xffff ? '0x' + (e.status >>> 0).toString(16).toUpperCase() : String(e.status);
    const said = [e.stdout, e.stderr].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim().slice(0, 400);
    let msg = `ZXPSignCmd ${a[0]} failed (exit ${code})${said ? ': ' + said : ''}`;
    if (a.includes('-tsa')) msg += '\nZXPSignCmd 4.1.103 for Windows is known to crash when given a timestamp server; try again without --tsa.';
    fail(msg);
  }
}

// Certificate ------------------------------------------------------------------------------------

let cert = opt('cert');
let password = process.env.SAHAJ_CERT_PASSWORD || '';
if (args.includes('--self-signed')) {
  const dir = path.join(root, '.tools', 'certs');
  fs.mkdirSync(dir, { recursive: true });
  cert = path.join(dir, 'sahaj-self-signed.p12');
  const pwFile = path.join(dir, 'sahaj-self-signed.password');
  if (!fs.existsSync(cert)) {
    password = crypto.randomBytes(18).toString('base64url');
    fs.writeFileSync(pwFile, password, { mode: 0o600 });
    sign(['-selfSignedCert', 'US', 'NA', 'Sahaj', 'Sahaj', password, cert, '-validityDays', '3650']);
    console.log(`created a self-signed certificate: ${path.relative(root, cert)} (password next to it; both ignored by git)`);
  } else {
    password = fs.readFileSync(pwFile, 'utf8').trim();
  }
}
if (!cert) fail('pass --self-signed, or --cert <file.p12> with its password in SAHAJ_CERT_PASSWORD.');
if (!fs.existsSync(cert)) fail(`certificate not found: ${cert}`);
if (!password) fail('set SAHAJ_CERT_PASSWORD to the certificate password.');

// Build and check -------------------------------------------------------------------------------

if (!args.includes('--skip-build')) {
  execFileSync(process.execPath, [path.join(root, 'tools', 'build.mjs')], { cwd: root, stdio: 'inherit' });
}
if (!fs.existsSync(path.join(ext, 'CSXS', 'manifest.xml'))) fail(`no build in ${path.relative(root, ext)}; run without --skip-build.`);
if (fs.existsSync(path.join(ext, '.debug'))) fail('dist holds a development build (it has a .debug file); run without --skip-build.');
const manifest = fs.readFileSync(path.join(ext, 'CSXS', 'manifest.xml'), 'utf8');
if (manifest.indexOf(`ExtensionBundleVersion="${version}"`) < 0) fail(`the build in dist is not version ${version}; run without --skip-build.`);
for (const f of ['LICENSE', 'THIRD-PARTY-NOTICES.txt']) {
  if (!fs.existsSync(path.join(ext, f))) fail(`the build in dist has no ${f}; run without --skip-build.`);
}

// Adobe's known issues: symlinks break the signature check after installation, and .DS_Store
// files are rejected. Neither belongs in the build; check anyway.
(function checkTree(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) fail(`symlink in the extension: ${p}`);
    if (e.name === '.DS_Store' || e.name === '__MACOSX' || e.name === 'Thumbs.db') {
      fs.rmSync(p, { recursive: true, force: true });
      continue;
    }
    if (e.isDirectory()) checkTree(p);
  }
})(ext);

// Sign and verify -------------------------------------------------------------------------------

fs.mkdirSync(outDir, { recursive: true });
const zxpName = `Sahaj-${version}.zxp`;
const zxp = path.join(outDir, zxpName);
fs.rmSync(zxp, { force: true });
const tsa = opt('tsa');
sign(['-sign', ext, zxp, cert, password, ...(tsa ? ['-tsa', tsa] : [])]);
const verified = sign(['-verify', zxp]);
if (!/verified/i.test(verified)) fail(`the signed package did not verify: ${verified}`);
console.log(`${path.relative(root, zxp)}: ${(fs.statSync(zxp).size / 1024).toFixed(0)} KB, ${verified.split('\n')[0]}`);

// The download ----------------------------------------------------------------------------------

const share = path.join(root, 'tools', 'share');
const folder = `Sahaj-${version}`;
const fill = (text) => text.replace(/\{\{VERSION\}\}/g, version);
const entries = [
  { name: `${folder}/${zxpName}`, data: fs.readFileSync(zxp) },
  { name: `${folder}/READ ME FIRST.txt`, data: Buffer.from(fill(fs.readFileSync(path.join(share, 'READ ME FIRST.txt'), 'utf8')).replace(/\r?\n/g, '\r\n')) },
  { name: `${folder}/Install Sahaj.bat`, data: Buffer.from(fs.readFileSync(path.join(share, 'Install Sahaj.bat'), 'utf8').replace(/\r?\n/g, '\r\n')) },
  { name: `${folder}/Uninstall Sahaj.bat`, data: Buffer.from(fs.readFileSync(path.join(share, 'Uninstall Sahaj.bat'), 'utf8').replace(/\r?\n/g, '\r\n')) },
  { name: `${folder}/install.ps1`, data: Buffer.from(fs.readFileSync(path.join(share, 'install.ps1'), 'utf8').replace(/\r?\n/g, '\r\n')) },
  { name: `${folder}/LICENSE.txt`, data: Buffer.from(fs.readFileSync(path.join(root, 'LICENSE'), 'utf8').replace(/\r?\n/g, '\r\n')) },
  { name: `${folder}/Install Sahaj.command`, data: Buffer.from(fs.readFileSync(path.join(share, 'Install Sahaj.command'), 'utf8').replace(/\r\n/g, '\n')), mode: 0o755 },
];
const zip = path.join(outDir, `Sahaj-${version}.zip`);
writeZip(zip, entries);
console.log(`${path.relative(root, zip)}: ${(fs.statSync(zip).size / 1024).toFixed(0)} KB (the download: installers and the .zxp)`);
