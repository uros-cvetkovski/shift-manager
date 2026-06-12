import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Smene — raspored spasilaca",
    short_name: "Smene",
    description: "Upravljanje smenama i radnim satima spasilaca",
    start_url: "/",
    display: "standalone",
    background_color: "#020617",
    theme_color: "#dc2626",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
