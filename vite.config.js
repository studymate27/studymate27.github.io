import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
    base: "/",
    plugins: [tailwindcss()],
    test: {
        include: ["tests/unit/**/*.test.js"],
        coverage: {
            include: ["src/domain/**"],
        },
    },
});
