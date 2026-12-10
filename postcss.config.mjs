// Tailwind runs through PostCSS so dev (Turbopack) and the production build
// (webpack) use the same pipeline. A Turbopack-only loader leaves webpack builds unstyled.
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
