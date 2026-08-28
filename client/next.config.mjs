import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The repo has a lockfile at the root (for the convenience scripts) and one in
 * client/, so Next cannot infer which directory is the workspace root. Pinning
 * it to this folder keeps file tracing correct — and matches the `client` root
 * directory the Vercel project is configured with.
 */
const projectRoot = dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingRoot: projectRoot,
  // The floating Next.js dev badge overlaps the bottom-left of the UI and lands
  // in screen recordings and screenshots. It never ships to production anyway.
  devIndicators: false
};

export default nextConfig;
