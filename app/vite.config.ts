import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  appType: "spa",
  server: {
    host: "0.0.0.0",
    port: 5173
  }
});
