/**
 * Navegadores para los que se agregan prefijos al CSS: los mismos que soporta
 * Next. Sin esta lista, autoprefixer miraba solo las últimas versiones y sacaba
 * `-webkit-backdrop-filter`: en los iPhone con iOS 17 o anterior la barra y los
 * popups quedaban transparentes, sin desenfocar lo de atrás.
 */
const BROWSERS = ['chrome 64', 'edge 79', 'firefox 67', 'opera 51', 'safari 12', 'ios_saf 12'];

export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: { overrideBrowserslist: BROWSERS },
  },
};
