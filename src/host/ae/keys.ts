/**
 * Keyframe snapshots: read everything that defines a keyframe (value, interpolation, temporal
 * ease, continuity, spatial tangents, roving, label) and write it back at any time. Moving,
 * copying and reversing keys are all built from these two operations.
 */

export type Prop = Property<UnknownPropertyType>;

export interface EaseData {
  speed: number;
  influence: number;
}

export interface SpatialData {
  inTangent: number[];
  outTangent: number[];
  continuous: boolean;
  autoBezier: boolean;
  roving: boolean;
}

export interface KeyData {
  time: number;
  value: any;
  inType: KeyframeInterpolationType;
  outType: KeyframeInterpolationType;
  inEase: EaseData[];
  outEase: EaseData[];
  temporalContinuous: boolean;
  temporalAutoBezier: boolean;
  spatial: SpatialData | null;
  label: number;
  selected: boolean;
}

function readEase(list: KeyframeEase[]): EaseData[] {
  const out: EaseData[] = [];
  for (let i = 0; i < list.length; i++) out.push({ speed: list[i].speed, influence: list[i].influence });
  return out;
}

function makeEase(list: EaseData[]): KeyframeEase[] {
  const out: KeyframeEase[] = [];
  for (let i = 0; i < list.length; i++) {
    const inf = list[i].influence;
    out.push(new KeyframeEase(list[i].speed, inf < 0.1 ? 0.1 : inf > 100 ? 100 : inf));
  }
  return out;
}

export function isSpatial(p: Prop): boolean {
  const t = p.propertyValueType;
  return p.isSpatial && (t === PropertyValueType.TwoD_SPATIAL || t === PropertyValueType.ThreeD_SPATIAL);
}

export function readKey(p: Prop, i: number): KeyData {
  const spatial = isSpatial(p);
  let label = 0;
  try {
    label = p.keyLabel(i);
  } catch (e) {
    label = 0;
  }
  return {
    time: p.keyTime(i),
    value: p.keyValue(i),
    inType: p.keyInInterpolationType(i),
    outType: p.keyOutInterpolationType(i),
    inEase: readEase(p.keyInTemporalEase(i) as KeyframeEase[]),
    outEase: readEase(p.keyOutTemporalEase(i) as KeyframeEase[]),
    temporalContinuous: p.keyTemporalContinuous(i),
    temporalAutoBezier: p.keyTemporalAutoBezier(i),
    spatial: spatial
      ? {
          inTangent: p.keyInSpatialTangent(i) as number[],
          outTangent: p.keyOutSpatialTangent(i) as number[],
          continuous: p.keySpatialContinuous(i),
          autoBezier: p.keySpatialAutoBezier(i),
          roving: p.keyRoving(i),
        }
      : null,
    label: label,
    selected: p.keySelected(i),
  };
}

export function readKeys(p: Prop, indices: number[]): KeyData[] {
  const out: KeyData[] = [];
  for (let i = 0; i < indices.length; i++) out.push(readKey(p, indices[i]));
  return out;
}

export function readAllKeys(p: Prop): KeyData[] {
  const out: KeyData[] = [];
  for (let i = 1; i <= p.numKeys; i++) out.push(readKey(p, i));
  return out;
}

/**
 * Create (or overwrite) a keyframe at `time` with the attributes of `k`. `value` replaces the
 * snapshot's value when given. Returns the new key's index.
 * Order matters: value, spatial tangents, temporal ease, flags, then interpolation types (setting
 * ease after the types would turn hold/linear keys back into Bezier).
 */
export function writeKey(p: Prop, k: KeyData, time: number, value?: any): number {
  p.setValueAtTime(time, value === undefined ? k.value : value);
  const i = p.nearestKeyIndex(time);
  applyAttributes(p, i, k);
  return i;
}

/** Apply a snapshot's interpolation, ease, flags, tangents and label to an existing key. */
export function applyAttributes(p: Prop, i: number, k: KeyData): void {
  if (k.spatial && isSpatial(p)) {
    try {
      (p as any).setSpatialTangentsAtKey(i, k.spatial.inTangent, k.spatial.outTangent);
      p.setSpatialContinuousAtKey(i, k.spatial.continuous);
      p.setSpatialAutoBezierAtKey(i, k.spatial.autoBezier);
    } catch (e) {
      /* tangents of another dimension count: leave AE's defaults */
    }
  }
  try {
    (p as any).setTemporalEaseAtKey(i, makeEase(k.inEase), makeEase(k.outEase));
  } catch (e) {
    /* ease dimension mismatch (different property type): keep defaults */
  }
  p.setTemporalContinuousAtKey(i, k.temporalContinuous);
  p.setTemporalAutoBezierAtKey(i, k.temporalAutoBezier);
  p.setInterpolationTypeAtKey(i, k.inType, k.outType);
  if (k.spatial && k.spatial.roving && isSpatial(p)) {
    try {
      p.setRovingAtKey(i, true);
    } catch (e) {
      /* first and last keys cannot rove */
    }
  }
  if (k.label) {
    try {
      p.setLabelAtKey(i, k.label);
    } catch (e) {
      /* older After Effects */
    }
  }
}

/** Remove keys by index, highest first so the remaining indices stay valid. */
export function removeKeys(p: Prop, indices: number[]): void {
  const sorted = indices.slice(0).sort((a, b) => b - a);
  for (let i = 0; i < sorted.length; i++) p.removeKey(sorted[i]);
}

/** Indices of keys whose time lies in [t0, t1] (inclusive, with a small tolerance). */
export function keysInRange(p: Prop, t0: number, t1: number, eps: number): number[] {
  const out: number[] = [];
  for (let i = 1; i <= p.numKeys; i++) {
    const t = p.keyTime(i);
    if (t >= t0 - eps && t <= t1 + eps) out.push(i);
  }
  return out;
}

export function isNumericValue(p: Prop): boolean {
  const t = p.propertyValueType;
  return (
    t === PropertyValueType.OneD ||
    t === PropertyValueType.TwoD ||
    t === PropertyValueType.TwoD_SPATIAL ||
    t === PropertyValueType.ThreeD ||
    t === PropertyValueType.ThreeD_SPATIAL ||
    t === PropertyValueType.COLOR
  );
}
