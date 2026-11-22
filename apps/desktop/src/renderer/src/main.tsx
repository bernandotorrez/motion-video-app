import '@gerak/ui/styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initAppI18n } from './i18n';
import { installErrorReporting } from './lib/errorReporting';
import { getJobStore } from './lib/useJob';

installErrorReporting();
getJobStore(); // mulai menampung event job:* sejak awal
const root = document.getElementById('root');
if (!root) throw new Error('Elemen #root tidak ditemukan');

void initAppI18n().then(() => {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
