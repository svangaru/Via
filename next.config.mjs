/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // pdfkit reads its built-in font metrics from node_modules at runtime;
    // bundling it breaks those paths, so load it as a plain Node module.
    serverComponentsExternalPackages: ["pdfkit"],
  },
};

export default nextConfig;
