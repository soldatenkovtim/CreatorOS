export default async (phase) => {
  const development = phase === "phase-development-server";
  const generateViews =
    phase !== "phase-production-server"
      ? (await import("./scripts/localized-views.mjs")).generateViews
      : undefined;
  generateViews?.();
  return {
    webpack(config) {
      if (development)
        config.plugins.push({
          apply(compiler) {
            compiler.hooks.beforeCompile.tap(
              "BackstageTranslations",
              generateViews,
            );
          },
        });
      return config;
    },
    serverExternalPackages: ["@electric-sql/pglite", "@prisma/client"],
    poweredByHeader: false,
    outputFileTracingIncludes: { "/*": ["./prisma/migrations/**/*"] },
    async headers() {
      return [
        {
          source: "/:path*",
          headers: [
            { key: "X-Content-Type-Options", value: "nosniff" },
            { key: "X-Frame-Options", value: "DENY" },
            {
              key: "Referrer-Policy",
              value: "strict-origin-when-cross-origin",
            },
          ],
        },
        {source:"/source/:token",headers:[{key:"X-Frame-Options",value:"SAMEORIGIN"},{key:"Cache-Control",value:"private, no-store"},{key:"Referrer-Policy",value:"no-referrer"}]},
        {source:"/sw.js",headers:[{key:"Cache-Control",value:"no-cache"}]},
      ];
    },
  };
};
