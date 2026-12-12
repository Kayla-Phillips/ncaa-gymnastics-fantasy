// Next.js: this file configures the build. Plain HTML has no build step; Next.js
// compiles your React pages into the HTML/CSS/JS files that actually get hosted.

/** @type {import('next').NextConfig} */
const nextConfig = {
  // 'export' turns the whole site into static files in out/, which is all GitHub Pages can host.
  // The trade-off: no Next.js server features (API routes, server actions). Supabase is our backend.
  output: 'export',
  // GitHub Pages serves the site at /<repo-name>/, so every link needs that prefix.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || '',
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
