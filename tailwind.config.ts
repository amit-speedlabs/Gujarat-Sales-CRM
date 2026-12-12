import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Matched to the STEMLearn.AI logo navy (#191f70)
        brand: { 50: "#eef0fb", 100: "#dadff5", 200: "#bcc3ec", 300: "#959fdf", 400: "#6873cc", 500: "#3a45b8", 600: "#283296", 700: "#1f2780", 900: "#191f70" },
      },
    },
  },
  plugins: [],
} satisfies Config;
