import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html", "lcov"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.test.{ts,tsx}",
        "src/**/*.spec.{ts,tsx}",
        "src/test/**",
        "src/app/layout.tsx",
        "src/app/globals.css",
        "src/app/page.tsx",
        "src/app/{demo,wall}/page.tsx",
        "src/app/admin/page.tsx",
        // Build-time image generation (verified via the build + smoke tests)
        "src/app/opengraph-image.tsx",
        "src/app/icon.tsx",
        "src/app/apple-icon.tsx",
        "src/components/**",
        // Shaders and scene assembly need a GPU; tools/shoot.mjs renders them.
        "src/tunnel/{boot,engine,experience,tsl}.ts",
        "src/tunnel/audio/sound.ts",
        "src/tunnel/materials/**",
        "src/tunnel/notes/{papers,pixels,sheet,shelf}.ts",
        "src/tunnel/world/{build,prints,props}.ts",
        "**/*.d.ts",
      ],
      thresholds: {
        statements: 70,
        branches: 65,
        functions: 70,
        lines: 70,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
