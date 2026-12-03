import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './index.css';
import { initPersistence } from './store/persist';
import { useStore } from './store/useStore';
import { useGameMode } from './game/rules';

const Game = lazy(() => import('./game/Game'));

/** Im Spielmodus läuft nur das Spiel – der Planer ist komplett ausgehängt (spart Leistung). */
function Root() {
  const game = useGameMode((s) => s.active);
  if (game)
    return (
      <Suspense fallback={<div className="fixed inset-0 flex items-center justify-center bg-[#1b2236] font-mono text-white">🧟 Spiel lädt …</div>}>
        <Game />
      </Suspense>
    );
  return <App />;
}

// Zugriff für Tests/Debugging in der Konsole
(window as unknown as { __wohnplaner: typeof useStore }).__wohnplaner = useStore;

void initPersistence();
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
