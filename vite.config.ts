import { defineConfig } from 'vite';

// Relative asset paths, so the build runs from any folder (GitHub Pages serves it under /<repo>/).
export default defineConfig({ base: './' });
