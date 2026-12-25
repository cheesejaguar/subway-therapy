import type { Metadata } from "next";
import TunnelExperience from "@/components/TunnelExperience";
import { tunnelPages } from "@/components/tunnel/pages";
import { preloadTunnel } from "@/components/tunnel/preloads";
import { getInitialWallNotes } from "@/lib/note-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

/**
 * Preview deployments may share the production database, so they show the
 * demonstration wall unless told otherwise. Production always shows the real one.
 */
function isDemo(): boolean {
  if (process.env.DEMO_WALL) return process.env.DEMO_WALL === "1";
  return process.env.VERCEL_ENV === "preview";
}

export default async function Home() {
  preloadTunnel();
  const demo = isDemo();
  const notes = demo
    ? []
    : await getInitialWallNotes().catch((error) => {
        console.error("Error loading initial wall notes:", error);
        return [];
      });
  return <TunnelExperience demo={demo} notes={notes} pages={tunnelPages()} />;
}
