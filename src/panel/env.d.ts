/** Globals provided by the build and by CEP. */

declare const __SAHAJ_VERSION__: string;
declare const __SAHAJ_DEV__: boolean;

interface CepFsResult<T = string> {
  err: number;
  data: T;
}

interface CepRuntime {
  evalScript(script: string, callback?: (result: string) => void): void;
  getHostEnvironment(): string;
  getSystemPath(type: string): string;
  getExtensionId(): string;
  addEventListener(type: string, listener: (event: { type: string; data: unknown }) => void, obj?: unknown): void;
  removeEventListener(type: string, listener: (event: { type: string; data: unknown }) => void, obj?: unknown): void;
  dispatchEvent(event: { type: string; scope: string; appId: string; extensionId: string; data: string }): void;
  requestOpenExtension(extensionId: string, params: string): void;
  closeExtension(): void;
  registerKeyEventsInterest(json: string): void;
  getCurrentApiVersion(): string;
}

interface CepGlobal {
  fs: {
    readFile(path: string, encoding?: string): CepFsResult;
    writeFile(path: string, data: string, encoding?: string): CepFsResult<undefined>;
    makedir(path: string): CepFsResult<undefined>;
    readdir(path: string): CepFsResult<string[]>;
    deleteFile(path: string): CepFsResult<undefined>;
    stat(path: string): CepFsResult<{ isFile(): boolean; isDirectory(): boolean; mtime: Date }>;
    showOpenDialogEx(allowMultiple: boolean, chooseDirectory: boolean, title: string, initialPath: string, fileTypes: string[], friendlyFilePrefix?: string, prompt?: string): CepFsResult<string[]>;
    showSaveDialogEx(title: string, initialPath: string, fileTypes: string[], defaultName: string, friendlyFilePrefix?: string, prompt?: string, nameFieldLabel?: string): CepFsResult<string>;
  };
  encoding: { UTF8: string; Base64: string };
  util: { openURLInDefaultBrowser(url: string): number };
}

interface Window {
  __adobe_cep__?: CepRuntime;
  cep?: CepGlobal;
}
