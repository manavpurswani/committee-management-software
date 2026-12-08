import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        // Navy on ivory: the grey scale is tinted toward navy, so every neutral in the app follows.
        neutral: {
          50: "#f7f5f0",
          100: "#efece4",
          200: "#e2dfd6",
          300: "#c9cbd1",
          400: "#9aa1b0",
          500: "#6b7487",
          600: "#4c566b",
          700: "#354058",
          800: "#24304a",
          900: "#1b2a4a",
          950: "#111a2e",
        },
        accent: "#2f7fc1",
      },
    },
  },
  plugins: [],
};
export default config;
