import type { NextConfig } from "next";

// Deployed: the browser calls /api on this site and we forward it to the backend (API_URL),
// so the httpOnly login cookie is on this site's domain. Not used locally (API_URL unset).
const backendApi = process.env.API_URL?.replace(/\/+$/, '');
const sameOriginApi = (process.env.NEXT_PUBLIC_API_URL ?? '').startsWith('/');

const nextConfig: NextConfig = {
  async rewrites() {
    return backendApi && sameOriginApi ? [{ source: '/api/:path*', destination: `${backendApi}/:path*` }] : [];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
