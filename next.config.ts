import type { NextConfig } from "next";

// The Docker build sets NEXT_OUTPUT=standalone for a small image; Vercel builds normally.
const config: NextConfig = {
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // A host named masked.* opens straight onto the masked email page.
  async rewrites() {
    return [{ source: "/", has: [{ type: "host", value: "masked\\..*" }], destination: "/masked" }];
  },
};

export default config;
