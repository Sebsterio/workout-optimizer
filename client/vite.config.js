import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [react()],
	resolve: {
		// Stopgap: @testing-library/react 9 pins a hoisted React 16 at the root; remove with it (M4 step 3 part B).
		dedupe: ["react", "react-dom"],
		alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
	},
	server: {
		port: 3000,
		strictPort: true,
		proxy: { "/api": "http://localhost:5000" },
	},
});
