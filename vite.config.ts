import { cpSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Copia os materiais originais preservados de Azathan (PDF, áudios, imagens e favicons)
 * para `dist/` no build de produção (GitHub Pages), evitando duplicação binária no Git.
 */
function preserveOriginalAssetsPlugin(): Plugin {
  const entriesToCopy = [
    'fundo.jpg',
    'favicons',
    'media',
    'pdfs'
  ];

  return {
    name: 'codex-preserve-original-assets',
    closeBundle() {
      const rootDir = process.cwd();
      const distDir = resolve(rootDir, 'dist');

      if (!existsSync(distDir)) {
        return;
      }

      for (const entry of entriesToCopy) {
        const sourcePath = resolve(rootDir, entry);
        const targetPath = resolve(distDir, entry);
        if (existsSync(sourcePath)) {
          cpSync(sourcePath, targetPath, { recursive: true, force: true });
        }
      }
    }
  };
}

export default defineConfig({
  base: '/Azathan-RPG/',
  plugins: [preserveOriginalAssetsPlugin()],
  build: {
    outDir: 'dist',
    emptyOutDir: true
  }
});
