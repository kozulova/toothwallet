import '@/i18n';
import '@/styles/index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from '@/app/app';
import { watchDeviceTheme } from '@/lib/settings';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

watchDeviceTheme();
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
