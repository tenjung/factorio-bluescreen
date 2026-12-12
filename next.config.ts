import type { NextConfig } from "next";

const config: NextConfig = {
  async rewrites() {
    return [{
      source: "/factory-map/:path*",
      destination: "https://day7-mac.tail27c6d8.ts.net:8443/:path*",
    }];
  },
};
export default config;
