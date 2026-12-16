import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaPlugin } from "@prisma/nextjs-monorepo-workaround-plugin";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "../..");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Workspace packages ship TypeScript source; Next compiles them.
  transpilePackages: ["@via/core", "@via/db", "@via/integrations", "@via/ml"],
  experimental: {
    // Trace files from the whole monorepo so serverless bundles include them.
    outputFileTracingRoot: repoRoot,
    // pdfkit reads its built-in font metrics from node_modules at runtime;
    // bundling it breaks those paths, so load it as a plain Node module.
    serverComponentsExternalPackages: ["pdfkit"],
  },
  webpack: (config, { isServer }) => {
    // Copies Prisma's query engine next to the server bundle; without it,
    // Prisma can't find its engine in a pnpm monorepo on Vercel.
    if (isServer) config.plugins = [...config.plugins, new PrismaPlugin()];
    return config;
  },
};

export default nextConfig;
