/**
 * Utility types missing from types-for-adobe's ExtendScript (ES3) library, which the host
 * type-checks against instead of TypeScript's own lib. Types only: nothing here exists at run
 * time, so it cannot smuggle ES5+ library calls into the host.
 */
type Exclude<T, U> = T extends U ? never : T;
type Extract<T, U> = T extends U ? T : never;
type NonNullable<T> = T & {};
type Required<T> = { [P in keyof T]-?: T[P] };
type Omit<T, K extends keyof any> = Pick<T, Exclude<keyof T, K>>;
type ReturnType<T extends (...args: any) => any> = T extends (...args: any) => infer R ? R : any;
type Parameters<T extends (...args: any) => any> = T extends (...args: infer P) => any ? P : never;
type PropertyKey = string | number;
interface ReadonlyArray<T> {
  readonly length: number;
  readonly [n: number]: T;
}
interface ConcatArray<T> {
  readonly length: number;
  readonly [n: number]: T;
  join(separator?: string): string;
  slice(start?: number, end?: number): T[];
}
interface TemplateStringsArray extends ReadonlyArray<string> {
  readonly raw: readonly string[];
}

/** ExtendScript (ES3) supports function replacers; the library typings omit them. */
interface String {
  replace(searchValue: RegExp | string, replacer: (substring: string, ...args: any[]) => string): string;
}

/** Version string injected by the build (esbuild `define`). */
declare const __SAHAJ_VERSION__: string;
