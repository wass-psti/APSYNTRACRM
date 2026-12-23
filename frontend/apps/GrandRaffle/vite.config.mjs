import tailwind from "@tailwindcss/vite";
export default {
  resolve: { dedupe: ["react", "react-dom"] },
  base: "./",
  plugins: [tailwind()],
  build: { outDir: "build" },
};
