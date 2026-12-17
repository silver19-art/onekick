import type { NextConfig } from "next";
import { PUBLIC_SITE } from "./src/lib/site";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Lets the page on the public address call the API. No cookies cross over: it sends its id in a header.
  headers: async () => [{
    source: "/api/:path*",
    headers: [
      { key: "Access-Control-Allow-Origin", value: PUBLIC_SITE },
      { key: "Access-Control-Allow-Methods", value: "GET, POST, OPTIONS" },
      { key: "Access-Control-Allow-Headers", value: "content-type, x-onekick-id" },
      { key: "Access-Control-Max-Age", value: "86400" },
    ],
  }],
};
export default nextConfig;
