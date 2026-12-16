import { build } from 'esbuild';

await build({
  entryPoints: [
    'packages/converters/src/word-converter.js',
    'packages/converters/src/review-pdf.js',
  ],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  outdir: 'client/vendor',
  entryNames: '[name]',
  minify: true,
  sourcemap: false,
});
