import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Up to 6 photos of < 5 MB each per form (Railway has no small request cap of its own).
  experimental: { serverActions: { bodySizeLimit: "32mb" } },
};

export default nextConfig;
