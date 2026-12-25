import type { Metadata } from "next";
import TunnelExperience from "@/components/TunnelExperience";

export const metadata: Metadata = { title: "The tunnel (concept)", robots: { index: false, follow: false } };

/**
 * Preview deployments and local work without a database show the demonstration
 * wall, whose notes never leave the browser. Production shows the real one.
 */
const demo = process.env.DEMO_WALL ? process.env.DEMO_WALL === "1" : process.env.VERCEL_ENV !== "production";

export default function TunnelPage() {
  return <TunnelExperience demo={demo} />;
}
