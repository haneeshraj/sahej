/**
 * Persistent JSON documents for settings, presets and palettes:
 *   Windows  %APPDATA%\Sahaj\<name>.json
 *   macOS    ~/Library/Application Support/Sahaj/<name>.json
 * Plain files (not CEP's localStorage) so they survive reinstalls, can be backed up and are
 * shared by both Sahaj panels. In a browser preview, localStorage stands in.
 */
import { inCep, systemPath } from '../host/cep.ts';

const PREFIX = 'sahaj:';

export function dataDir(): string {
  return systemPath('userData') + '/Sahaj';
}

function filePath(name: string): string {
  return dataDir() + '/' + name + '.json';
}

function ensureDir(path: string): void {
  const fs = window.cep!.fs;
  const parts = path.split('/');
  let cur = '';
  for (let i = 0; i < parts.length; i++) {
    cur = i === 0 ? parts[0] : cur + '/' + parts[i];
    if (!cur || /^[A-Za-z]:$/.test(cur)) continue;
    if (fs.stat(cur).err !== 0) fs.makedir(cur);
  }
}

export function readText(name: string): string | null {
  if (!inCep || !window.cep) {
    return window.localStorage.getItem(PREFIX + name);
  }
  const r = window.cep.fs.readFile(filePath(name));
  return r.err === 0 ? r.data : null;
}

export function writeText(name: string, text: string): boolean {
  if (!inCep || !window.cep) {
    try {
      window.localStorage.setItem(PREFIX + name, text);
      return true;
    } catch {
      return false;
    }
  }
  const path = filePath(name);
  ensureDir(path.slice(0, path.lastIndexOf('/')));
  // Write to a temporary file first so a crash mid-write cannot truncate the user's data.
  const tmp = path + '.tmp';
  if (window.cep.fs.writeFile(tmp, text).err !== 0) return false;
  const r = window.cep.fs.writeFile(path, text);
  window.cep.fs.deleteFile(tmp);
  return r.err === 0;
}

export function readJson<T>(name: string, fallback: T): T {
  const text = readText(name);
  if (text == null) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(name: string, value: unknown): boolean {
  return writeText(name, JSON.stringify(value, null, 2));
}

/** Read a file the user picked (import). */
export function readExternal(path: string): string | null {
  if (!window.cep) return null;
  const r = window.cep.fs.readFile(path);
  return r.err === 0 ? r.data : null;
}

export function writeExternal(path: string, text: string): boolean {
  if (!window.cep) return false;
  return window.cep.fs.writeFile(path, text).err === 0;
}

/** Read a binary file the user picked (e.g. an .ase swatch file). */
export function readExternalBytes(path: string): Uint8Array | null {
  if (!window.cep) return null;
  const r = window.cep.fs.readFile(path, window.cep.encoding.Base64);
  if (r.err !== 0) return null;
  const bin = window.atob(r.data);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function writeExternalBytes(path: string, bytes: Uint8Array): boolean {
  if (!window.cep) return false;
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return window.cep.fs.writeFile(path, window.btoa(bin), window.cep.encoding.Base64).err === 0;
}

export function pickOpenFile(title: string, types: string[]): string | null {
  if (!window.cep) return null;
  const r = window.cep.fs.showOpenDialogEx(false, false, title, '', types);
  return r.err === 0 && r.data && r.data.length ? r.data[0] : null;
}

export function pickSaveFile(title: string, types: string[], defaultName: string): string | null {
  if (!window.cep) return null;
  const r = window.cep.fs.showSaveDialogEx(title, '', types, defaultName);
  return r.err === 0 && r.data ? r.data : null;
}
