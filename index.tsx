
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Não foi possível encontrar o elemento root no HTML");
}

const root = createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Sinaliza ao HTML que a aplicação foi montada com sucesso
(window as any).reactMounted = true;
const loader = document.getElementById('emergency-loader');
if (loader) loader.style.display = 'none';
