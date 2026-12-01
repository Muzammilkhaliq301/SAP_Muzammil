import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Page bodies are read from disk at runtime (src/data/pages.ts), so make
  // sure server output includes them.
  outputFileTracingIncludes: {
    "/*": ["./content/pages/**/*.html"],
  },
  // This is the MENA site: /products shows the captured sap.com/mena products
  // page (sub-nav, portfolio categories) rather than the global US capture.
  // Same redirects as sap.com for these short addresses.
  async redirects() {
    return [
      { source: "/contact", destination: "/registration/contact", permanent: false },
      { source: "/support", destination: "/services-support", permanent: false },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [{ source: "/products", destination: "/mena/products" }],
      afterFiles: [],
      // Media that captured pages reference by site-relative path (SAP's
      // image server and DAM) is served from sap.com, as on the live site.
      fallback: [
        { source: "/is/image/:path*", destination: "https://www.sap.com/is/image/:path*" },
        { source: "/dam/:path*", destination: "https://www.sap.com/dam/:path*" },
        { source: "/content/dam/:path*", destination: "https://www.sap.com/content/dam/:path*" },
      ],
    };
  },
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
