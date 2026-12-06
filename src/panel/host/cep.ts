/**
 * Thin, typed wrapper over CEP's built-in `window.__adobe_cep__` and `window.cep` (instead of
 * Adobe's CSInterface.js). Outside After Effects (browser preview, tests) `inCep` is false and
 * callers fall back to the mock host and localStorage.
 */

const runtime = typeof window !== 'undefined' ? window.__adobe_cep__ : undefined;

export const inCep = !!runtime;

export interface SkinInfo {
  panelBackground: [number, number, number];
  fontFamily: string;
  fontSize: number;
}

interface HostEnvironment {
  appName?: string;
  appVersion?: string;
  appId?: string;
  appSkinInfo?: {
    baseFontFamily?: string;
    baseFontSize?: number;
    panelBackgroundColor?: { color?: { red: number; green: number; blue: number } };
  };
}

export function hostEnvironment(): HostEnvironment {
  if (!runtime) return {};
  try {
    return JSON.parse(runtime.getHostEnvironment()) as HostEnvironment;
  } catch {
    return {};
  }
}

export function skin(): SkinInfo {
  const env = hostEnvironment();
  const c = env.appSkinInfo?.panelBackgroundColor?.color;
  return {
    panelBackground: c ? [c.red, c.green, c.blue] : [35, 35, 35],
    fontFamily: env.appSkinInfo?.baseFontFamily || '',
    fontSize: env.appSkinInfo?.baseFontSize || 11,
  };
}

/** Evaluate ExtendScript; resolves with the raw result string. */
export function evalScript(script: string, timeoutMs = 120000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!runtime) {
      reject(new Error('Not running inside After Effects.'));
      return;
    }
    let done = false;
    const timer = setTimeout(() => {
      if (!done) {
        done = true;
        reject(new Error('After Effects did not answer in time.'));
      }
    }, timeoutMs);
    runtime.evalScript(script, (res) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(res);
    });
  });
}

/** A file system path from CEP's file: URL form. */
export function systemPath(type: 'userData' | 'extension' | 'commonFiles' | 'myDocuments'): string {
  if (!runtime) return '';
  const p = decodeURI(runtime.getSystemPath(type));
  return navigator.platform.indexOf('Win') === 0 ? p.replace(/^file:\/{3}/, '') : p.replace(/^file:\/{2}/, '');
}

export function onHostEvent(type: string, fn: (data: unknown) => void): () => void {
  if (!runtime) return () => {};
  const listener = (ev: { data: unknown }) => {
    let d = ev?.data;
    if (typeof d === 'string') {
      try {
        d = JSON.parse(d);
      } catch {
        /* plain string payload */
      }
    }
    fn(d);
  };
  runtime.addEventListener(type, listener);
  return () => runtime.removeEventListener(type, listener);
}

/**
 * Broadcast to the other Sahaj panel (main <-> Mini). CEP 12 drops events whose extensionId is
 * empty, so the sender's own id is always set.
 */
export function broadcast(type: string, data: unknown): void {
  if (!runtime) {
    window.dispatchEvent(new CustomEvent('sahaj:' + type, { detail: data }));
    return;
  }
  const env = hostEnvironment();
  let self = '';
  try {
    self = runtime.getExtensionId();
  } catch {
    /* very old host */
  }
  runtime.dispatchEvent({ type, scope: 'APPLICATION', appId: env.appId || '', extensionId: self, data: JSON.stringify(data ?? {}) });
}

export function openUrl(url: string): void {
  if (window.cep?.util) window.cep.util.openURLInDefaultBrowser(url);
  else window.open(url, '_blank');
}

export function extensionId(): string {
  try {
    return runtime ? runtime.getExtensionId() : 'browser';
  } catch {
    return '';
  }
}

export function openExtension(id: string): void {
  try {
    runtime?.requestOpenExtension(id, '');
  } catch {
    /* not fatal */
  }
}

export const THEME_CHANGED = 'com.adobe.csxs.events.ThemeColorChanged';
