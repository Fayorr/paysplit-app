import type { NextConfig } from "next";

import { apiOrigin } from "./src/lib/api/origin";

const nextConfig: NextConfig = {
  agentRules: false,
  devIndicators: false,
  experimental: { agentUpgrade: false },
  poweredByHeader: false,
  async rewrites() {
    return apiOrigin ? [{ source: "/api/:path*", destination: `${apiOrigin}/:path*` }] : [];
  },
};

export default nextConfig;
