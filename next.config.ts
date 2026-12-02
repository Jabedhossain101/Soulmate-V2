import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-DNS-Prefetch-Control", value: "on" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  async redirects() {
    return [
      { source: "/biodata", destination: "/biodatas", permanent: true },
      { source: "/biodata/:id", destination: "/biodatas/:id", permanent: true },
      { source: "/added-member", destination: "/dashboard/biodata/create", permanent: true },
      { source: "/add-biodata", destination: "/dashboard/biodata/create", permanent: true },
      { source: "/profile", destination: "/dashboard/profile", permanent: true },
      { source: "/pricing", destination: "/membership", permanent: true },
      { source: "/dashboard/edit-biodata", destination: "/dashboard/biodata/edit", permanent: true },
      { source: "/dashboard/view-biodata", destination: "/dashboard/biodata", permanent: true },
      { source: "/dashboard/got-married", destination: "/dashboard/success-story", permanent: true },
      { source: "/admin-dashboard", destination: "/admin", permanent: true },
      { source: "/admin-dashboard/:path*", destination: "/admin", permanent: true },
    ];
  },
};

export default nextConfig;
