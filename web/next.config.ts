import type { NextConfig } from "next";

// The backend (server/) runs separately. In dev we proxy API and generated-image
// requests to it so the browser only talks to one origin (the frontend), which
// suits single-gateway environments. Override the target with BACKEND_ORIGIN.
const BACKEND_ORIGIN = process.env.BACKEND_ORIGIN ?? "http://127.0.0.1:3001";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${BACKEND_ORIGIN}/api/:path*` },
      { source: "/images/:path*", destination: `${BACKEND_ORIGIN}/images/:path*` },
      { source: "/health", destination: `${BACKEND_ORIGIN}/health` },
    ];
  },
};

export default nextConfig;
