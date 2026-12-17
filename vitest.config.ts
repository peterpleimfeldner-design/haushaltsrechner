import { defineConfig } from 'vitest/config';

// Ein Testlauf für alle Arbeitsbereiche. Jeder Arbeitsbereich ist ein eigenes Vitest-Projekt.
// (Vitest 5 kennt keine Datei vitest.workspace.ts mehr; die Projekte stehen deshalb hier.)
export default defineConfig({
  test: {
    passWithNoTests: true,
    projects: [
      {
        test: {
          name: 'shared',
          root: './shared',
          include: ['test/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'server',
          root: './server',
          include: ['test/**/*.test.ts', 'dev/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'testdaten',
          root: './testdaten',
          include: ['test/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'sicherheit',
          root: './test/sicherheit',
          include: ['**/*.test.ts'],
          environment: 'node',
        },
      },
      './app/vite.config.ts',
    ],
  },
});
