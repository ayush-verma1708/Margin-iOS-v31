import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.join(root, 'client'),
  base: './',
  plugins: [{
    name: 'pdf-worker-js-extension',
    generateBundle(_options, bundle) {
      const worker = Object.values(bundle).find(item =>
        item.type === 'asset' && item.fileName.endsWith('/pdf.worker.compat.min.mjs'));
      if (!worker) throw new Error('Vite did not emit the PDF.js compatibility worker');

      const oldName = worker.fileName;
      const newName = oldName.replace(/\.mjs$/, '.js');
      delete bundle[oldName];
      this.emitFile({
        type: 'asset',
        fileName: newName,
        source: worker.source,
      });

      for (const item of Object.values(bundle)) {
        if (item.type === 'chunk') item.code = item.code.replaceAll(oldName, newName);
      }
    },
  }],
  build: {
    outDir: path.join(root, 'www'),
    emptyOutDir: true,
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        assetFileNames: 'assets/[name][extname]',
        chunkFileNames: 'assets/[name].js',
        entryFileNames: '[name].js',
      },
    },
  },
});
