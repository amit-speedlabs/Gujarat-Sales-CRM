import type { MetadataRoute } from "next";

// Lets phones "Add to Home Screen" / "Install app": the CRM then opens full-screen with its own icon.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "STEMLearn Sales CRM",
    short_name: "Sales CRM",
    description: "STEMLearn.AI school and coaching sales CRM for the Gujarat field team",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#191f70",
    icons: [
      { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/pwa/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Log a visit or meeting", short_name: "Log visit", url: "/visits/new", icons: [{ src: "/pwa/icon-192.png", sizes: "192x192" }] },
      { name: "Follow-ups due today", short_name: "Tasks", url: "/followups", icons: [{ src: "/pwa/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
