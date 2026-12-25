import type { Metadata } from "next";
import { preload } from "react-dom";
import TunnelExperience from "@/components/TunnelExperience";

export const metadata: Metadata = { title: "The tunnel (concept)", robots: { index: false, follow: false } };

/**
 * Preview deployments and local work without a database show the demonstration
 * wall, whose notes never leave the browser. Production shows the real one.
 */
const demo = process.env.DEMO_WALL ? process.env.DEMO_WALL === "1" : process.env.VERCEL_ENV !== "production";

const version = `?v=${process.env.NEXT_PUBLIC_TUNNEL_VERSION}`;

export default function TunnelPage() {
  // Start the big downloads with the page instead of after its scripts.
  for (const name of ["tunnel", "set"]) preload(`/tunnel/${name}.glb.gz${version}`, { as: "fetch", crossOrigin: "anonymous" });
  for (const name of ["floor", "paint", "wood"]) preload(`/tunnel/${name}.webp${version}`, { as: "image", crossOrigin: "anonymous" });
  return <TunnelExperience demo={demo} />;
}
