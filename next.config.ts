import type { NextConfig } from "next";

// The frontend always calls same-origin relative URLs (/api/...). This rewrite
// routes them to the FastAPI backend:
//  - dev: proxied to the local Uvicorn server (default http://127.0.0.1:8000),
//    so there is no CORS and the dev flow mirrors production.
//  - prod: sent to "/api/", which Vercel serves via the Python function
//    (api/index.py); the original path is preserved so FastAPI routing matches.
const BACKEND_URL = process.env.BACKEND_URL || "http://127.0.0.1:8000";
const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: isDev ? `${BACKEND_URL}/api/:path*` : "/api/",
      },
    ];
  },
};

export default nextConfig;
