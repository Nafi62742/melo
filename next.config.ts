import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Build folder. Set NEXT_DIST_DIR to run a second local copy (e.g. with the database off)
  // next to a normal `npm run dev`; Next.js allows only one dev server per build folder.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Dev server only: let phones and tablets on the same Wi-Fi open `npm run dev`
  // through this computer's network address (e.g. http://192.168.50.109:3000).
  // Without this, Next.js blocks its dev scripts for that address, the page never
  // becomes interactive, and buttons such as the mobile menu and chat do nothing.
  // Has no effect on production builds.
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*'],
  images: {
    unoptimized: true,
    formats: ['image/avif', 'image/webp'],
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
