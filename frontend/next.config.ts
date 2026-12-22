import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Kubernetes image (Aspire's AddNextJsApp) runs .next/standalone/server.js; next dev ignores it.
  output: "standalone",
  // Memoizes components and hooks at build time (babel-plugin-react-compiler): new code needs no useMemo/useCallback.
  reactCompiler: true,
  // <Link href> and router.push are checked against the app's routes (types from next dev/build/typegen).
  typedRoutes: true,
  // Pages are prerendered as far as they go without a request (a static shell, the rest streamed per request), and links
  // prefetch each route's shell once.
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "example.com" },
    ],
  },
};

export default nextConfig;
