import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@xyflow/react/dist/base.css';
import './styles.css';
import App from './App';

registerSW({ immediate: true });

// iOS: block pinch-zoom of the whole page (React Flow handles its own zoom)
document.addEventListener('gesturestart', (e) => e.preventDefault());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
