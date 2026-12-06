import type { NextConfig } from "next";

const apiOrigin = process.env.PAYSPLIT_API_ORIGIN ?? "http://127.0.0.1:4000";

const nextConfig: NextConfig = {
  agentRules: false,
  devIndicators: false,
  experimental: { agentUpgrade: false },
  poweredByHeader: false,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiOrigin}/:path*` }];
  },
};

export default nextConfig;
