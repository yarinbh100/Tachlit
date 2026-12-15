// Loads pdf.js as a module from this site and hands it to the app (no eval, so a strict CSP holds).
import * as pdfjs from './pdf.min.mjs';
window.__pdfjs = pdfjs;
window.dispatchEvent(new Event('pdfjs-ready'));
