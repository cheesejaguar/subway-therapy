import { texture } from "three/tsl";
import type { Texture } from "three/webgpu";

// Shader nodes are composed dynamically (swizzles, chained operators), which
// the published typings cannot follow. One alias keeps that in a single place.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type N = any;

export const tex = (map: Texture, at: N): N => texture(map, at);
