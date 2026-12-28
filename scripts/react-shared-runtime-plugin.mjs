/**
 * Vite/Rolldown plugin redirecting react / react-dom / react/jsx-runtime imports
 * to the shared ESM vendor runtime (frontend/vendor/react-runtime.js) via relative URL.
 * Works under strict CSP (script-src 'self') with zero bare specifiers or importmap.
 */
export function sharedReactRuntimePlugin({ runtimeImportPath }) {
  if (typeof runtimeImportPath !== 'string' || !runtimeImportPath.endsWith('react-runtime.js')) {
    throw new TypeError('sharedReactRuntimePlugin requires a relative runtimeImportPath ending in react-runtime.js');
  }

  const VIRTUAL_REACT = '\0shared-react';
  const VIRTUAL_REACT_DOM = '\0shared-react-dom';
  const VIRTUAL_REACT_DOM_CLIENT = '\0shared-react-dom-client';
  const VIRTUAL_JSX_RUNTIME = '\0shared-jsx-runtime';

  return {
    name: 'apsyntra-shared-react-runtime',
    enforce: 'pre',
    resolveId(id) {
      if (id === runtimeImportPath) return { id, external: true };
      if (id === 'react') return VIRTUAL_REACT;
      if (id === 'react-dom') return VIRTUAL_REACT_DOM;
      if (id === 'react-dom/client') return VIRTUAL_REACT_DOM_CLIENT;
      if (id === 'react/jsx-runtime' || id === 'react/jsx-dev-runtime') return VIRTUAL_JSX_RUNTIME;
      return null;
    },
    load(id) {
      if (id === VIRTUAL_REACT) {
        return `export * from ${JSON.stringify(runtimeImportPath)}; export { default } from ${JSON.stringify(runtimeImportPath)};`;
      }
      if (id === VIRTUAL_REACT_DOM) {
        return `export { createPortal, flushSync, preconnect, prefetchDNS, preinit, preinitModule, preload, preloadModule, requestFormReset, unstable_batchedUpdates, useFormState, useFormStatus, ReactDOM as default } from ${JSON.stringify(runtimeImportPath)};`;
      }
      if (id === VIRTUAL_REACT_DOM_CLIENT) {
        return `export { createRoot, hydrateRoot } from ${JSON.stringify(runtimeImportPath)};`;
      }
      if (id === VIRTUAL_JSX_RUNTIME) {
        return `export { jsx, jsxs, JsxFragment as Fragment } from ${JSON.stringify(runtimeImportPath)};`;
      }
      return null;
    },
  };
}
