import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SsoRoot } from './components/Auth/SsoRoot.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SsoRoot />
  </StrictMode>
);
