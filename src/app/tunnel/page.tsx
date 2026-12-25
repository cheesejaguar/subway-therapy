import type { Metadata } from "next";
import TunnelExperience from "@/components/TunnelExperience";

export const metadata: Metadata = { title: "The tunnel (concept)", robots: { index: false, follow: false } };

export default function TunnelPage() {
  return <TunnelExperience />;
}
