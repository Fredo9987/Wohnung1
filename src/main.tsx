import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './index.css';
import { initPersistence } from './store/persist';
import { useStore } from './store/useStore';

// Zugriff für Tests/Debugging in der Konsole
(window as unknown as { __wohnplaner: typeof useStore }).__wohnplaner = useStore;

void initPersistence();
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
