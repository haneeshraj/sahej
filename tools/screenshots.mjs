// Regenerates the README images in docs/images: the panels run in headless Chrome on the
// simulated After Effects host (src/panel/host/mock.ts), are captured scene by scene, and the
// captures are laid out into the collages the README shows.
//
//   npm run screenshots                 build, then capture everything
//   options: --skip-build               use the build already in dist/dev.sahaj.ae
//            --only <image>             make one collage (for example: --only easing)
//
// Needs Google Chrome, Chromium or Microsoft Edge; set CHROME_PATH if it is not found.
// Raw captures and the browser profile go to target/screenshots (ignored by git).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const dist = path.join(root, 'dist', 'dev.sahaj.ae');
const work = path.join(root, 'target', 'screenshots');
const raw = path.join(work, 'raw');
const out = path.join(root, 'docs', 'images');

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const local = process.env.LOCALAPPDATA || '';
  const candidates = {
    win32: [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
      path.join(local, 'Google/Chrome/Application/chrome.exe'),
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ],
    darwin: [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    ],
    linux: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'],
  }[process.platform] || [];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error('Chrome not found: set CHROME_PATH to Chrome, Chromium or Edge.');
  return found;
}

// Scenes: what to click, from a fresh panel, before the capture --------------------------------

const PANEL = { width: 320, height: 680 };

/** Helpers a scene uses; every click waits for the panel to settle. */
function helpers(page) {
  const settle = () => new Promise((r) => setTimeout(r, 250));
  const clickWhere = async (selector, match) => {
    const ok = await page.evaluate(
      (sel, m) => {
        const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
        const el = [...document.querySelectorAll(sel)].find((x) => norm(x.textContent) === m || x.getAttribute('aria-label') === m);
        if (el) el.click();
        return !!el;
      },
      selector,
      match,
    );
    if (!ok) throw new Error(`nothing to click: ${selector} "${match}"`);
    await settle();
  };
  return {
    settle,
    tab: (name) => clickWhere('.tab', name),
    /** A tool's page: its settings chevron, or the tile itself for page-only tools. */
    page: async (title) => {
      const more = await page.$(`.tile-more[aria-label="${title} settings"]`);
      if (more) {
        await more.click();
        await settle();
      } else await clickWhere('.tile-main', title);
    },
    click: async (selector) => {
      await page.click(selector);
      await settle();
    },
    text: clickWhere,
  };
}

const scenes = {
  'animate-board': (h) => h.tab('Animate'),
  'marker-motion': async (h) => {
    await h.tab('Animate');
    await h.page('Marker Motion');
  },
  'marker-motion-grow': async (h) => {
    await h.tab('Animate');
    await h.page('Marker Motion');
    await h.text('.segmented button', 'Grow');
  },
  'vertex-nulls': async (h) => {
    await h.tab('Animate');
    await h.page('Vertex Nulls');
    await h.click('.more-toggle');
  },
  beats: async (h) => {
    await h.tab('Animate');
    await h.page('Beat Markers');
  },
  wiggle: async (h) => {
    await h.tab('Animate');
    await h.page('Wiggle');
    await h.click('.more-toggle');
  },
  counter: async (h) => {
    await h.tab('Animate');
    await h.page('Counter');
  },
  // The preview holds half a second in, the second line still growing.
  textify: async (h, page) => {
    await page.evaluate(() => (window.__sahajTextifyAt = 0.5));
    await h.tab('Animate');
    await h.page('Textify');
  },
  // The lower half of the page: a look's values, the timing and the extras.
  'textify-lower': async (h, page) => {
    await page.evaluate(() => (window.__sahajTextifyAt = 0.5));
    await h.tab('Animate');
    await h.page('Textify');
    await h.text('.chip', 'Blur in');
    await page.evaluate(() => {
      const c = document.querySelector('.content');
      c.scrollTop = c.scrollHeight;
    });
    await h.settle();
  },
  'split-text': async (h) => {
    await h.tab('Animate');
    await h.page('Split Text');
  },
  connect: async (h) => {
    await h.tab('Animate');
    await h.page('Connect Layers');
  },
  'stagger-graph': async (h) => {
    await h.tab('Animate');
    await h.page('Stagger');
    await h.text('.segmented button', 'Graph');
  },
  'easing-board': (h) => h.tab('Easing'),
  inertia: async (h) => {
    await h.tab('Easing');
    await h.page('Inertia');
  },
  'easing-curve': async (h) => {
    await h.tab('Easing');
    await h.page('Ease');
  },
  'easing-speed': async (h) => {
    await h.tab('Easing');
    await h.page('Ease');
    await h.text('.segmented button', 'Speed');
  },
  'layout-board': (h) => h.tab('Layout'),
  arrange: async (h) => {
    await h.tab('Layout');
    await h.page('Arrange');
  },
  grids: async (h) => {
    await h.tab('Layout');
    await h.page('Grids');
    await h.text('.grid-kind', 'Golden spiral');
  },
  'color-board': (h) => h.tab('Color'),
  palette: async (h) => {
    await h.tab('Color');
    await h.page('Palette');
  },
  harmonies: async (h) => {
    await h.tab('Color');
    await h.page('Harmonies');
  },
  'project-board': (h) => h.tab('Project'),
  rename: async (h) => {
    await h.tab('Project');
    await h.page('Rename');
  },
  focus: async (h) => {
    await h.tab('Project');
    await h.page('Focus to Group');
  },
  'customize-panel': (h) => h.tab('Customize'),
  'customize-favorites': async (h) => {
    await h.tab('Customize');
    await h.text('.customize-tabs button', 'Favorites');
  },
  search: async (h, page) => {
    await h.tab('Easing');
    await page.keyboard.down('Control');
    await page.keyboard.press('k');
    await page.keyboard.up('Control');
    await h.settle();
    await page.keyboard.type('ease', { delay: 30 });
    await h.settle();
  },
  // "More options": closed with a changed setting (the badge), then open.
  'stagger-more-closed': async (h) => {
    await h.tab('Animate');
    await h.page('Stagger');
    await h.click('.more-toggle');
    await h.text('.toggle', 'Random order');
    await h.click('.more-toggle');
  },
  'stagger-more-open': async (h) => {
    await h.tab('Animate');
    await h.page('Stagger');
    await h.click('.more-toggle');
    await h.text('.toggle', 'Random order');
  },
};

/** Sahaj Mini, docked as a bar. */
const MINI = { width: 400, height: 40 };

// Collages ----------------------------------------------------------------------------------------

const collages = {
  hero: [
    ['easing-speed', 'Easing: speed graph'],
    ['marker-motion', 'Marker Motion'],
    ['palette', 'Live palettes'],
    ['layout-board', 'Layout tools'],
  ],
  animate: [
    ['animate-board', 'The Animate board'],
    ['marker-motion-grow', 'Marker Motion: Grow'],
    ['stagger-graph', 'Stagger along a curve'],
    ['vertex-nulls', 'Vertex Nulls: points follow nulls'],
  ],
  motion: [
    ['beats', 'Beat Markers'],
    ['wiggle', 'Wiggle, with sliders on the layer'],
    ['counter', 'Counter'],
    ['connect', 'Connect Layers'],
  ],
  text: [
    ['textify', 'Textify: preview, looks and effects'],
    ['textify-lower', 'Effect values, timing and extras'],
    ['split-text', 'Split Text'],
  ],
  easing: [
    ['easing-board', 'The Easing board'],
    ['easing-curve', 'Curve'],
    ['easing-speed', 'Speed, with sliders'],
    ['inertia', 'Inertia, with its keyframes'],
  ],
  layout: [
    ['layout-board', 'The Layout board'],
    ['arrange', 'Arrange in a grid'],
    ['grids', 'Composition grids'],
  ],
  color: [
    ['color-board', 'The Color board'],
    ['palette', 'Palette'],
    ['harmonies', 'Harmonies'],
  ],
  project: [
    ['project-board', 'The Project board'],
    ['rename', 'Rename with patterns'],
    ['focus', 'Focus groups'],
  ],
  calm: [
    ['stagger-more-closed', 'Main choices first'],
    ['stagger-more-open', 'The rest, one click away'],
    ['project-board', 'Boards fold their extra tools'],
  ],
  customize: [
    ['search', 'Search every tool (Ctrl/Cmd+K)'],
    ['customize-panel', 'Preferences'],
    ['customize-favorites', 'Favorites and Sahaj Mini'],
  ],
};

async function capture(browser, name) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ ...PANEL, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(path.join(dist, 'index.html')).href);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await new Promise((r) => setTimeout(r, 400));
  await scenes[name](helpers(page), page);
  await page.mouse.move(0, PANEL.height - 1); // no hover states or tooltips in the picture
  await new Promise((r) => setTimeout(r, 200));
  await page.screenshot({ path: path.join(raw, name + '.png') });
  await page.close();
  if (errors.length) throw new Error(`${name}: ${errors.join('; ')}`);
}

async function captureMini(browser) {
  const page = await browser.newPage();
  await page.setViewport({ ...MINI, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(path.join(dist, 'mini.html')).href);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: path.join(raw, 'mini.png') });
  await page.close();
}

const STYLE = `
  body { margin: 0; font: 13px/1.4 "Segoe UI", system-ui, -apple-system, sans-serif; color: #b8b8b8;
         background: linear-gradient(135deg, #17171a 0%, #1d1b19 60%, #241d15 100%); }
  .row { display: inline-flex; gap: 22px; padding: 26px 28px 22px; align-items: flex-start; }
  figure { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 10px; }
  img { display: block; border-radius: 10px; border: 1px solid #3a3a3a; box-shadow: 0 10px 28px rgba(0,0,0,.45); }
  figcaption { letter-spacing: .01em; }
`;

async function collage(browser, name, items) {
  const html = `<!doctype html><meta charset="utf-8"><style>${STYLE}</style><div class="row">${items
    .map(([scene, caption]) => `<figure><img src="${pathToFileURL(path.join(raw, scene + '.png')).href}" width="${PANEL.width}" height="${PANEL.height}"><figcaption>${caption}</figcaption></figure>`)
    .join('')}</div>`;
  await compose(browser, name, html);
}

async function compose(browser, name, html) {
  const file = path.join(work, name + '.html');
  fs.writeFileSync(file, html);
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.5 });
  await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
  const box = await page.$eval('.row', (el) => {
    const r = el.getBoundingClientRect();
    return { width: Math.ceil(r.width), height: Math.ceil(r.height) };
  });
  await page.setViewport({ ...box, deviceScaleFactor: 1.5 });
  await page.screenshot({ path: path.join(out, name + '.png'), clip: { x: 0, y: 0, ...box } });
  await page.close();
}

// Run ---------------------------------------------------------------------------------------------

if (!args.includes('--skip-build')) execFileSync(process.execPath, [path.join(root, 'tools', 'build.mjs')], { cwd: root, stdio: 'inherit' });
if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error('No build in dist; run without --skip-build.');
fs.mkdirSync(raw, { recursive: true });
fs.mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: findChrome(),
  headless: true,
  userDataDir: path.join(work, 'profile'),
  args: ['--no-first-run', '--no-default-browser-check', '--allow-file-access-from-files', '--hide-scrollbars'],
});
try {
  const wanted = only ? { [only]: collages[only] } : collages;
  if (only && !collages[only] && only !== 'mini') throw new Error(`no image "${only}"; choose from: ${Object.keys(collages).join(', ')}, mini`);
  const needed = new Set(Object.values(wanted).filter(Boolean).flat().map(([scene]) => scene));
  for (const scene of needed) await capture(browser, scene);
  for (const [name, items] of Object.entries(wanted)) if (items) await collage(browser, name, items);
  if (!only || only === 'mini') {
    await captureMini(browser);
    await compose(
      browser,
      'mini',
      `<!doctype html><meta charset="utf-8"><style>${STYLE}</style><div class="row"><figure><img src="${pathToFileURL(path.join(raw, 'mini.png')).href}" width="${MINI.width}" height="${MINI.height}"><figcaption>Sahaj Mini: your favorites as a slim bar</figcaption></figure></div>`,
    );
  }
  console.log(`docs/images: ${fs.readdirSync(out).filter((f) => f.endsWith('.png')).length} images`);
} finally {
  await browser.close();
}
