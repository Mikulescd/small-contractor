import type { MetadataRoute } from "next";

/** Lets phones add ContractorCRM to the Home Screen as an app (needed for iPhone notices). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ContractorCRM",
    short_name: "ContractorCRM",
    description: "Leads, estimates, jobs and crews for general contractors.",
    start_url: "/jobs",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#18181b",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
