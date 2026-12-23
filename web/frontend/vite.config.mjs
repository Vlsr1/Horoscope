import { fileURLToPath } from "node:url";

const backend = "http://127.0.0.1:" + (process.env.PORT ?? "3000");

export default {
  root: fileURLToPath(new URL(".", import.meta.url)),
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "^/api/(?:horoscopes|archive|status)(?:/|\\?|$)": backend,
      "/api/admin/": { target: backend, changeOrigin: false },
    },
  },
};
