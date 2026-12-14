import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Hide the round "N" dev badge (dev server only); errors still show.
  devIndicators: false,
  // CRM is fully dynamic (auth-gated, DB-backed) — classic rendering model,
  // pages opt into force-dynamic explicitly.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
