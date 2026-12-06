import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";
const config: NextConfig = {
  output: "export",
  turbopack: { root: fileURLToPath(new URL(".", import.meta.url)) },
  basePath: "/APSYNTRACRM/inventory-preview",
  trailingSlash: true,
  images: { unoptimized: true },
};
export default config;
