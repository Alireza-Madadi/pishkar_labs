import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: "apps/web",
  base: "/labs/",
  plugins: [react()],
  build: { outDir: "../../dist", emptyOutDir: true }
});
