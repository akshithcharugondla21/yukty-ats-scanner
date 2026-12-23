import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['pdfjs-dist'],
  poweredByHeader: false,
};

export default nextConfig;
