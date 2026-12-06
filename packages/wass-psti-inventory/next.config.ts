import type { NextConfig } from "next";
const config: NextConfig = {
  output: "export",
  basePath: "/APSYNTRACRM/inventory-preview",
  trailingSlash: true,
  images: { unoptimized: true },
};
export default config;
