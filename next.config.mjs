import { readFileSync } from "node:fs";

const uploadSecurityHeaders = JSON.parse(
  readFileSync(new URL("./src/lib/storage/upload-security-headers.json", import.meta.url), "utf8"),
);

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The shared library ships TypeScript sources (ADR-012).
  transpilePackages: ["@mi/auth", "@mi/core", "@mi/db", "@mi/http", "@mi/mail", "@mi/next", "@mi/storage"],
  // PGlite ships optional Node-only code paths (socket server). Keep it external so the bundler does not resolve them.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Drizzle loads SQL migrations from a runtime directory rather than static imports.
  // The setup's starter pack reads its panel image at runtime as well.
  outputFileTracingIncludes: { "/*": ["./drizzle/**/*"], "/api/setup": ["./src/lib/setup/starter-pack/*.png"] },
  async headers() {
    return [{ source: "/assets/uploads/:path*", headers: uploadSecurityHeaders }];
  },
};

export default nextConfig;
