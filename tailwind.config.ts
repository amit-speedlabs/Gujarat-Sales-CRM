import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { 50: "#eef6ff", 100: "#d9eaff", 500: "#2f6fec", 600: "#1f57cf", 700: "#1a46a6", 900: "#14285a" },
      },
    },
  },
  plugins: [],
} satisfies Config;
