import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { AuthProvider } from './context/AuthContext';
import { ShopProvider } from './context/ShopContext';
import { ToastProvider } from './components/common/Toast';
import { CloudGate } from './components/common/CloudGate';
import './index.css';

// Global error safety net - ensures unhandled errors never crash the entire window
window.addEventListener('error', (event) => {
  console.error('[Global Window Error Caught]:', event.error || event.message);
  // Prevent default browser crash if possible
  event.preventDefault();
});

window.addEventListener('unhandledrejection', (event) => {
  console.warn('[Global Unhandled Promise Rejection]:', event.reason);
  event.preventDefault();
});

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <CloudGate>
    <AuthProvider>
      <ShopProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </ShopProvider>
    </AuthProvider>
    </CloudGate>
  </React.StrictMode>
);

