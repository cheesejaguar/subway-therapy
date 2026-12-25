import { preload } from "react-dom";

const version = `?v=${process.env.NEXT_PUBLIC_TUNNEL_VERSION}`;

/** Starts the tunnel's big downloads with the page instead of after its scripts. */
export function preloadTunnel(): void {
  for (const name of ["tunnel", "set"]) preload(`/tunnel/${name}.glb.gz${version}`, { as: "fetch", crossOrigin: "anonymous" });
  for (const name of ["floor", "paint", "wood"]) preload(`/tunnel/${name}.webp${version}`, { as: "image", crossOrigin: "anonymous" });
}
