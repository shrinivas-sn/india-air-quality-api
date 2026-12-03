import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import AppContent from './App';
import { DEFAULT_SITE_URL } from './content/site';
import { OriginProvider } from './lib/site';
import './styles.css';

const rootEl = document.getElementById('root');
const tree = (
  <React.StrictMode>
    <OriginProvider value={DEFAULT_SITE_URL}>
      <BrowserRouter>
        <AppContent />
      </BrowserRouter>
    </OriginProvider>
  </React.StrictMode>
);

if (rootEl.hasChildNodes()) {
  hydrateRoot(rootEl, tree);
} else {
  createRoot(rootEl).render(tree);
}
