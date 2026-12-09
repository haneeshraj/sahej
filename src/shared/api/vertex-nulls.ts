/**
 * Vertex Nulls: a null at every point of the selected paths (shape paths or masks), parented to
 * the layer, and an expression on the path that makes each point follow its null. Release keeps
 * the shape and removes the rig. Decisions: docs/SPEC-NOTES.md.
 */
import type { OpResult } from '../protocol.ts';

export interface VertexNullsArgs {
  /** Width and height of each null's box, in pixels (4 to 400). */
  size: number;
}

export interface VertexNullsResult extends OpResult {
  /** Paths rigged (create) or released (release). */
  paths: number;
  /** Nulls created (create) or deleted (release). */
  nulls: number;
}

export interface VertexNullsApi {
  /**
   * Rigs the selected paths: selected Path or Mask properties first, then the paths inside
   * selected shape groups, else every Bezier path of the selected shape layers and every mask of
   * other selected layers. Parametric shapes and paths with an expression are skipped.
   */
  'vertexNulls.create': { args: VertexNullsArgs; result: VertexNullsResult };
  /**
   * Releases the rigs on the selected paths, layers or vertex nulls: the path keeps its current
   * shape (frame-by-frame keyframes when the nulls or groups move), the expression goes, and the
   * nulls are deleted unless other layers are parented to them.
   */
  'vertexNulls.release': { args: Record<string, never>; result: VertexNullsResult };
}
