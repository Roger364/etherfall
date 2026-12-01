import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { GameProvider } from './game/store';
import { LangProvider } from './game/i18nProvider';
import App from './App';
import '../public/fonts/fonts.css';
import './styles.css';

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <LangProvider>
      <GameProvider>
        <App />
      </GameProvider>
    </LangProvider>
  </StrictMode>,
);
