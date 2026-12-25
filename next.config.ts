import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import type { NextConfig } from "next";

/** A fingerprint of the tunnel's files, so they can be cached for good and still update. */
function tunnelVersion(): string {
  const hash = createHash("sha256"), dir = "public/tunnel";
  for (const name of readdirSync(dir).sort()) hash.update(name).update(readFileSync(`${dir}/${name}`));
  return hash.digest("hex").slice(0, 10);
}

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_TUNNEL_VERSION: tunnelVersion() },
  // The address the tunnel was previewed at.
  async redirects() {
    return [{ source: "/tunnel", destination: "/demo", permanent: false }];
  },
  async headers() {
    return [{ source: "/tunnel/:file(.+\\.(?:webp|glb|gz|mp3))", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
};

export default nextConfig;
