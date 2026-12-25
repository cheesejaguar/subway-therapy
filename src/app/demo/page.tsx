import type { Metadata } from "next";
import TunnelExperience from "@/components/TunnelExperience";
import { tunnelPages } from "@/components/tunnel/pages";
import { preloadTunnel } from "@/components/tunnel/preloads";

export const metadata: Metadata = {
  title: { absolute: "Subway Therapy, in the tunnel" },
  description: "A walk through the 14th Street tunnel where Subway Therapy began. Take a note, write on it, and stick it on the wall.",
  alternates: { canonical: "/demo" },
  robots: { index: false, follow: false },
  openGraph: { title: "Subway Therapy, in the tunnel", description: "Take a note, write on it, and stick it on the wall.", url: "/demo", images: [{ url: "/tunnel/share.jpg", width: 1200, height: 630, alt: "A subway tunnel with hundreds of sticky notes on its tiled wall, and a small table with two chairs" }] },
  twitter: { card: "summary_large_image", images: ["/tunnel/share.jpg"] },
};

/** A full wall to show people. Its notes are samples, and anything written here never leaves the browser. */
export default function DemoPage() {
  preloadTunnel();
  return <TunnelExperience demo notes={[]} pages={tunnelPages()} />;
}
