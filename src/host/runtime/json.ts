/**
 * JSON serializer for ExtendScript, which has no JSON object. Output is plain ASCII (everything
 * else is \u-escaped) so it survives CEP's string bridge whatever the host's encoding.
 * The host never parses JSON: arguments arrive as object literals in the evaluated call.
 */

function hex4(ch: string): string {
  let h = ch.charCodeAt(0).toString(16);
  while (h.length < 4) h = '0' + h;
  return '\\u' + h;
}

function quote(s: string): string {
  return (
    '"' +
    s
      .replace(/[\\"]/g, (c: string) => '\\' + c)
      .replace(/[^\x20-\x7e]/g, hex4) +
    '"'
  );
}

export function stringify(v: unknown): string {
  if (v === null || v === undefined) return 'null';
  const t = typeof v;
  if (t === 'number') return isFinite(v as number) ? String(v) : 'null';
  if (t === 'boolean') return v ? 'true' : 'false';
  if (t === 'string') return quote(v as string);
  if (v instanceof Array) {
    const parts: string[] = [];
    for (let i = 0; i < v.length; i++) parts.push(stringify(v[i]));
    return '[' + parts.join(',') + ']';
  }
  if (t === 'object') {
    const parts: string[] = [];
    const o = v as { [k: string]: unknown };
    for (const k in o) {
      if (o.hasOwnProperty(k) && o[k] !== undefined && typeof o[k] !== 'function') {
        parts.push(quote(k) + ':' + stringify(o[k]));
      }
    }
    return '{' + parts.join(',') + '}';
  }
  return quote(String(v));
}
