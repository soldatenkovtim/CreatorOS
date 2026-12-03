import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Backstage",
    short_name: "Backstage",
    start_url: "/viewer/home",
    scope: "/",
    display: "standalone",
    background_color: "#0e0e0e",
    theme_color: "#0e0e0e",
    icons: [192, 512].map((size) => ({
      src: "/pwa-" + size + ".png",
      sizes: size + "x" + size,
      type: "image/png",
      purpose: "maskable",
    })),
  };
}
