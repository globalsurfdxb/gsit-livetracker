import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a second instance (e.g. a verification server) build into its own folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
