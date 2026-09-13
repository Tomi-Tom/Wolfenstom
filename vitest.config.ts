import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.ts'],
    server: {
      // `@tombp/arcade` 0.1.0 publie un dist dont les imports relatifs n'ont
      // pas d'extension (`./fiches` et non `./fiches.js`) : Node refuse de les
      // resoudre, Vite sait le faire. On le fait donc passer par Vite plutot
      // que par le resolveur de Node. A retirer quand le paquet publiera des
      // specificateurs complets.
      deps: { inline: [/@tombp\/arcade/] },
    },
  },
});
