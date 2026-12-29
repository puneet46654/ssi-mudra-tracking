import path from "node:path";
import type { NextConfig } from "next";

const development = process.env.NODE_ENV === "development";
// Where the data lives: "browser" = this browser's own storage (local use), "api" = the backend on /api.
const dataMode = process.env.NEXT_PUBLIC_DATA_MODE || (development ? "browser" : "api");
// The backend folder sits next to this one; its code runs in the browser in local mode.
const root = path.join(import.meta.dirname, "..");

const nextConfig: NextConfig = {
  // One folder with its own server for AWS; Vercel packs the pages itself.
  output: process.env.VERCEL ? undefined : "standalone",
  outputFileTracingRoot: root,
  // cacheComponents stays off: it keeps pages you left alive in the background, and on a shared tablet the
  // log in form and the screens of the person before must be gone.
  devIndicators: false,
  // The only picture is the small logo: no image server needed.
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_DATA_MODE: dataMode },
  // On AWS, CloudFront sends /api/* to the backend Lambda. Locally this can point at `npm run dev` in backend/.
  async rewrites() {
    const target = process.env.API_PROXY_TARGET;
    return target ? [{ source: "/api/:path*", destination: `${target}/api/:path*` }] : [];
  },
  turbopack: {
    root,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
