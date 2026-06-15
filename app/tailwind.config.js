/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Paleta clara estilo Apple
        bg: "#f5f5f7",       // fondo general (gris Apple)
        panel: "#ffffff",    // tarjetas
        panel2: "#f0f0f2",   // chips / rellenos suaves
        line: "#e5e5ea",     // bordes finos
        txt: "#1d1d1f",      // texto principal (casi negro Apple)
        muted: "#86868b",    // texto secundario
        brand: "#c9a227",    // dorado Top White
        brand2: "#e9d18a",
        verde: "#34c759",    // system green
        amarillo: "#ff9500", // system orange
        rojo: "#ff3b30",     // system red
        azul: "#007aff",     // system blue
      },
      borderRadius: { xl2: "18px" },
      boxShadow: {
        card: "0 1px 2px rgba(0,0,0,0.04), 0 4px 12px rgba(0,0,0,0.05)",
        soft: "0 1px 3px rgba(0,0,0,0.06)",
      },
    },
  },
  plugins: [],
};
