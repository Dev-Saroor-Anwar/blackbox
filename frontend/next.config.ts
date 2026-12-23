import type { NextConfig } from "next";

// Where the Blackbox API lives. Set BLACKBOX_API_URL to override either default.
const apiUrl =
  process.env.BLACKBOX_API_URL ||
  (process.env.VERCEL ? "https://blackbox-api-pqtw.onrender.com" : "http://127.0.0.1:8000");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  // The free API server can take up to a minute to wake, so wait longer than the usual 30 s.
  experimental: { proxyTimeout: 90_000 },
  // The browser only ever talks to this site, so the API needs no cross-origin (CORS) setup.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/:path*` }];
  },
  async redirects() {
    // Addresses from before Blackbox had more than one project.
    return [
      { source: "/timeline", destination: "/p/demo/timeline", permanent: false },
      { source: "/incidents/:path*", destination: "/p/demo/incidents/:path*", permanent: false },
      { source: "/p/:project", destination: "/p/:project/overview", permanent: false },
    ];
  },
};

export default nextConfig;
