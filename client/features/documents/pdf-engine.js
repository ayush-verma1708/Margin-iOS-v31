// Keep the main renderer and its worker on the same PDF.js compatibility build.
// The generic build assumes modern Map/Iterator/Promise APIs absent on some iPads.
import * as pdfjs from '../../vendor/pdf.compat.min.mjs';
pdfjs.GlobalWorkerOptions.workerSrc=new URL('../../vendor/pdf.worker.compat.min.mjs',import.meta.url).href;
export { pdfjs };
