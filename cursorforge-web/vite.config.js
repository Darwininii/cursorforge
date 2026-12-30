import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  root: "web",
  plugins: [tailwind()],
  build: { assetsInlineLimit: 0, outDir: "../dist", emptyOutDir: true },
});
