import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Crux · Climbing training",
    short_name: "Crux",
    description: "Follow a climbing plan, log sessions and track progress at the wall or offline.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#101211",
    theme_color: "#101211",
    categories: ["sports", "health"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
