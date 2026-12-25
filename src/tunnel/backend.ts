/**
 * Safari, and every browser on iPhone and iPad, sometimes shows a WebGPU canvas
 * before its frame is finished, so the picture vanishes for one frame. WebGL
 * hands frames over differently there, so those browsers get WebGL.
 * `?gl` and `?gpu` choose by hand, for comparing the two.
 */
export function prefersWebGL(q: URLSearchParams, vendor: string): boolean {
  if (q.has("gl")) return true;
  if (q.has("gpu")) return false;
  return vendor.startsWith("Apple");
}
