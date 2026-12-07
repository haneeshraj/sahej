// Builds the Sahaj CEP extension into dist/dev.sahaj.ae.
//
//   node tools/build.mjs [--dev] [--install]
//
//   --dev      readable panel bundles with inline source maps, plus a .debug file
//              (Chrome DevTools at http://localhost:8095 for the panel, 8096 for Sahaj Mini)
//   --install  copy the build into the user's CEP extensions folder and enable unsigned
//              extensions (PlayerDebugMode) for CSXS 11 and 12
//
// Host pipeline (src/host -> host/sahaj.jsx): esbuild bundles the TypeScript modules into one
// IIFE without lowering anything, TypeScript lowers that to ES3, then the output is parsed as
// ES3 with acorn and scanned for library calls ExtendScript lacks. A failing check stops the
// build, so a broken host script never reaches After Effects.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import ts from 'typescript';
import * as acorn from 'acorn';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dev = args.includes('--dev');
const install = args.includes('--install');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const BUNDLE_ID = 'dev.sahaj.ae';
const out = path.join(root, 'dist', BUNDLE_ID);

function log(msg) {
  process.stdout.write(msg + '\n');
}

// ---------------------------------------------------------------------------------------------
// Licenses

const COPYRIGHT = 'Copyright (c) 2026 Haneesh Raj Banisetti';

/** Folders of the npm packages that went into the bundles, from esbuild's metafiles. */
const bundledPackages = new Set();
function notePackages(metafile) {
  for (const input of Object.keys(metafile.inputs)) {
    const m = input.replace(/\\/g, '/').match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//);
    if (m) bundledPackages.add(path.resolve(m[1]));
  }
}

/**
 * THIRD-PARTY-NOTICES.txt: the license of every npm package bundled into the extension. The
 * minified bundles drop comments (legalComments: 'none'), so the notices travel in this file.
 */
function thirdPartyNotices() {
  const packages = [...bundledPackages]
    .map((dir) => ({ dir, meta: JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')) }))
    .sort((a, b) => (a.meta.name < b.meta.name ? -1 : 1));
  const parts = packages.map(({ dir, meta }) => {
    const file = fs.readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(f));
    if (!file) throw new Error(`build: ${meta.name} is bundled but has no license file to ship with it`);
    const text = fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n').trim();
    return `${meta.name} ${meta.version} (${meta.license})\n\n${text}\n`;
  });
  return {
    names: packages.map((p) => p.meta.name),
    text:
      'Sahaj is under the MIT License (see LICENSE). It includes the following open source software.\n\n' +
      parts.join('\n' + '-'.repeat(80) + '\n\n'),
  };
}

// ---------------------------------------------------------------------------------------------
// Host

/** Library members ExtendScript (ES3) does not have; any appearance in the output fails the build. */
const FORBIDDEN = [
  /\bObject\.(defineProperty|defineProperties|create|keys|getOwnPropertyNames|getOwnPropertyDescriptor|freeze|seal|getPrototypeOf|entries|values)\b/,
  /\bArray\.(isArray|from|of)\b/,
  /\bJSON\.(parse|stringify)\b/,
  /\b(Symbol|Promise|Reflect|Proxy|WeakMap|WeakSet)\b/,
  /\bnew (Map|Set)\b/,
  /\bDate\.now\b/,
];

export async function buildHost() {
  const bundled = await esbuild.build({
    entryPoints: [path.join(root, 'src/host/main.ts')],
    bundle: true,
    write: false,
    format: 'iife',
    target: 'esnext',
    platform: 'neutral',
    charset: 'ascii',
    legalComments: 'none',
    define: { __SAHAJ_VERSION__: JSON.stringify(pkg.version) },
    logLevel: 'silent',
    metafile: true,
  });
  notePackages(bundled.metafile);
  const modern = bundled.outputFiles[0].text;
  const lowered = ts.transpileModule(modern, {
    fileName: 'sahaj-host.ts',
    reportDiagnostics: true,
    transformers: { after: [parenthesizeConditionals, parenthesizeMixedOperators] },
    compilerOptions: {
      target: ts.ScriptTarget.ES3,
      // The bundle has no imports or exports, so CommonJS emits no module code at all; "None"
      // is rejected by transpileModule's implied isolatedModules.
      module: ts.ModuleKind.CommonJS,
      ignoreDeprecations: '5.0',
      removeComments: false,
      newLine: ts.NewLineKind.LineFeed,
      noEmitHelpers: false,
    },
  });
  const diags = (lowered.diagnostics || []).filter((d) => d.category === ts.DiagnosticCategory.Error && d.code !== 5101 && d.code !== 5107);
  if (diags.length) {
    for (const d of diags) log('host: ' + ts.flattenDiagnosticMessageText(d.messageText, '\n'));
    throw new Error('host: lowering to ES3 failed');
  }
  // ExtendScript may read a BOM-less file in the system code page, so the script must be pure
  // ASCII: escape whatever slipped through (inside strings and regular expressions \uXXXX means
  // the same character). The CommonJS emit's "use strict" prologue has no meaning there.
  const code = lowered.outputText
    .replace(/^"use strict";\n/, '')
    .replace(/[^\x00-\x7f]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  checkEs3(code);
  const header =
    '/* Sahaj ' + pkg.version + ' for Adobe After Effects. Host script (ExtendScript).\n' +
    '   ' + COPYRIGHT + '. MIT License: see LICENSE.\n' +
    '   Generated by tools/build.mjs: do not edit. */\n';
  return header + code;
}

/**
 * ExtendScript parses chained conditionals left to right: `a ? b : c ? d : e` runs as
 * `(a ? b : c) ? d : e` (found by tests/ae: a "copier" request came out as "integrate").
 * Wrap every conditional that sits inside another conditional in parentheses, so the host
 * source can use ordinary JavaScript.
 */
function parenthesizeConditionals(context) {
  const f = context.factory;
  const wrap = (n) => (ts.isConditionalExpression(n) ? f.createParenthesizedExpression(n) : n);
  const visit = (node) => {
    node = ts.visitEachChild(node, visit, context);
    if (ts.isConditionalExpression(node)) {
      return f.updateConditionalExpression(node, wrap(node.condition), node.questionToken, wrap(node.whenTrue), node.colonToken, wrap(node.whenFalse));
    }
    return node;
  };
  return (sourceFile) => ts.visitNode(sourceFile, visit);
}

/**
 * ExtendScript also gives && no more precedence than ||: `true || false && false` is false
 * there, and `a === 'x' || b && c` runs as `(a === 'x' || b) && c` (found by tests/ae: a
 * stroke target found no strokes on a shape that also had a fill). The bitwise operators get the
 * same treatment to be safe. Wrap every such operand whose operator differs from its parent's in
 * parentheses, so the host source can use ordinary JavaScript precedence.
 */
const MIXED = new Set([ts.SyntaxKind.BarBarToken, ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarToken, ts.SyntaxKind.CaretToken, ts.SyntaxKind.AmpersandToken]);
function parenthesizeMixedOperators(context) {
  const f = context.factory;
  const op = (n) => n.operatorToken.kind;
  const wrap = (child, parent) => (ts.isBinaryExpression(child) && MIXED.has(op(child)) && op(child) !== op(parent) ? f.createParenthesizedExpression(child) : child);
  const visit = (node) => {
    node = ts.visitEachChild(node, visit, context);
    if (ts.isBinaryExpression(node) && MIXED.has(op(node))) {
      return f.updateBinaryExpression(node, wrap(node.left, node), node.operatorToken, wrap(node.right, node));
    }
    return node;
  };
  return (sourceFile) => ts.visitNode(sourceFile, visit);
}

const MIXED_ACORN = { LogicalExpression: ['||', '&&', '??'], BinaryExpression: ['|', '^', '&'] };
const mixedOp = (n) => n && MIXED_ACORN[n.type] && MIXED_ACORN[n.type].includes(n.operator);

function checkEs3(code) {
  let ast;
  try {
    ast = acorn.parse(code, { ecmaVersion: 3, allowReserved: 'never', sourceType: 'script', preserveParens: true, locations: true });
  } catch (e) {
    const lines = code.split('\n');
    const at = e.loc ? e.loc.line : 0;
    const ctx = lines.slice(Math.max(0, at - 3), at + 2).map((l, i) => String(at - 2 + i).padStart(6) + ' | ' + l).join('\n');
    throw new Error('host: output is not valid ES3 (' + e.message + '):\n' + ctx);
  }
  // Safety net for parenthesizeConditionals: no bare conditional directly inside another.
  (function walk(node) {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'ConditionalExpression') {
      for (const part of [node.test, node.consequent, node.alternate]) {
        if (part && part.type === 'ConditionalExpression') throw new Error('host: unparenthesized nested conditional at line ' + part.loc.start.line);
      }
    }
    // Safety net for parenthesizeMixedOperators.
    if (mixedOp(node)) {
      for (const part of [node.left, node.right]) {
        if (mixedOp(part) && part.operator !== node.operator) throw new Error('host: unparenthesized ' + part.operator + ' inside ' + node.operator + ' at line ' + part.loc.start.line);
      }
    }
    for (const key of Object.keys(node)) {
      const v = node[key];
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object' && typeof v.type === 'string') walk(v);
    }
  })(ast);
  const lines = code.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // TypeScript's helpers feature-test before use (e.g. `Object.assign || function`), which is fine.
    if (/\|\|\s*function|typeof (Symbol|Reflect)|Object\.setPrototypeOf \|\|/.test(line)) continue;
    for (const re of FORBIDDEN) {
      if (re.test(line)) throw new Error('host: line ' + (i + 1) + ' uses ' + line.match(re)[0] + ', which ExtendScript lacks:\n  ' + line.trim());
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Panel

const PANEL_BANNER = `/* Sahaj ${pkg.version}. ${COPYRIGHT}. MIT License: see LICENSE. Bundled libraries: THIRD-PARTY-NOTICES.txt */`;

async function buildPanel() {
  const result = await esbuild.build({
    entryPoints: {
      main: path.join(root, 'src/panel/main.tsx'),
      mini: path.join(root, 'src/panel/mini.tsx'),
    },
    outdir: path.join(out, 'panel'),
    bundle: true,
    format: 'iife',
    target: ['chrome88'],
    jsx: 'automatic',
    jsxImportSource: 'preact',
    minify: !dev,
    sourcemap: dev ? 'inline' : false,
    charset: 'utf8',
    legalComments: 'none',
    define: {
      __SAHAJ_VERSION__: JSON.stringify(pkg.version),
      __SAHAJ_DEV__: JSON.stringify(dev),
    },
    loader: { '.svg': 'text' },
    logLevel: 'warning',
    metafile: true,
    banner: { js: PANEL_BANNER, css: PANEL_BANNER },
  });
  notePackages(result.metafile);
  return result;
}

function html(entry, title) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="./panel/${entry}.css">
</head>
<body>
<div id="app"></div>
<script src="./panel/${entry}.js"></script>
</body>
</html>
`;
}

function manifest() {
  const tpl = fs.readFileSync(path.join(root, 'cep/manifest.template.xml'), 'utf8');
  const icons = fs.existsSync(path.join(root, 'assets/menu-icons'))
    ? `<Icons>
            <Icon Type="Normal">./icons/menu-normal.png</Icon>
            <Icon Type="RollOver">./icons/menu-rollover.png</Icon>
            <Icon Type="DarkNormal">./icons/menu-dark.png</Icon>
            <Icon Type="DarkRollOver">./icons/menu-dark-rollover.png</Icon>
          </Icons>`
    : '';
  return tpl.replace(/\{\{VERSION\}\}/g, pkg.version).replace(/\{\{ICONS\}\}/g, icons);
}

const DEBUG_FILE = `<?xml version="1.0" encoding="UTF-8"?>
<ExtensionList>
  <Extension Id="${BUNDLE_ID}.panel"><HostList><Host Name="AEFT" Port="8095"/></HostList></Extension>
  <Extension Id="${BUNDLE_ID}.mini"><HostList><Host Name="AEFT" Port="8096"/></HostList></Extension>
</ExtensionList>
`;

function copyDir(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const f of fs.readdirSync(src)) {
    const s = path.join(src, f);
    const d = path.join(dst, f);
    if (fs.statSync(s).isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function cepExtensionsDir() {
  return process.platform === 'win32'
    ? path.join(process.env.APPDATA, 'Adobe', 'CEP', 'extensions')
    : path.join(os.homedir(), 'Library', 'Application Support', 'Adobe', 'CEP', 'extensions');
}

function enableUnsignedExtensions() {
  for (const v of ['11', '12']) {
    try {
      if (process.platform === 'win32') {
        execFileSync('reg', ['add', `HKCU\\Software\\Adobe\\CSXS.${v}`, '/v', 'PlayerDebugMode', '/t', 'REG_SZ', '/d', '1', '/f'], { stdio: 'ignore' });
      } else {
        execFileSync('defaults', ['write', `com.adobe.CSXS.${v}`, 'PlayerDebugMode', '1'], { stdio: 'ignore' });
      }
    } catch {
      log(`warning: could not set PlayerDebugMode for CSXS.${v}`);
    }
  }
}

// ---------------------------------------------------------------------------------------------

async function main() {
  const t0 = Date.now();
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'host'), { recursive: true });
  fs.mkdirSync(path.join(out, 'CSXS'), { recursive: true });

  const host = await buildHost();
  fs.writeFileSync(path.join(out, 'host', 'sahaj.jsx'), host);
  log(`host   host/sahaj.jsx  ${(host.length / 1024).toFixed(1)} KB (ES3 checked)`);

  const panel = await buildPanel();
  for (const [file, info] of Object.entries(panel.metafile.outputs)) {
    log(`panel  ${path.relative(out, file).replace(/\\/g, '/')}  ${(info.bytes / 1024).toFixed(1)} KB`);
  }

  fs.writeFileSync(path.join(out, 'index.html'), html('main', 'Sahaj'));
  fs.writeFileSync(path.join(out, 'mini.html'), html('mini', 'Sahaj Mini'));
  fs.writeFileSync(path.join(out, 'CSXS', 'manifest.xml'), manifest());
  copyDir(path.join(root, 'assets/menu-icons'), path.join(out, 'icons'));
  copyDir(path.join(root, 'assets/fonts'), path.join(out, 'fonts'));
  fs.copyFileSync(path.join(root, 'LICENSE'), path.join(out, 'LICENSE'));
  const notices = thirdPartyNotices();
  fs.writeFileSync(path.join(out, 'THIRD-PARTY-NOTICES.txt'), notices.text);
  log(`legal  LICENSE, THIRD-PARTY-NOTICES.txt (${notices.names.join(', ')})`);
  if (dev) fs.writeFileSync(path.join(out, '.debug'), DEBUG_FILE);

  if (install) {
    const dst = path.join(cepExtensionsDir(), BUNDLE_ID);
    fs.rmSync(dst, { recursive: true, force: true });
    copyDir(out, dst);
    enableUnsignedExtensions();
    log(`installed to ${dst} (restart After Effects, then Window > Extensions > Sahaj)`);
  }
  log(`done in ${Date.now() - t0} ms`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message || e);
    process.exit(1);
  });
}
