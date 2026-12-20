import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { client } from './hooks/data.js';
import { SessionProvider } from './context/session.jsx';
import { App } from './routes/App.jsx';
import './styles.css';
import { RenderBoundary } from './components/RenderBoundary.jsx';
document.documentElement.dataset.theme =
  localStorage.getItem('stockflow.theme') || 'light';
createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={client}>
    <BrowserRouter>
      <SessionProvider>
        <RenderBoundary>
          <App />
        </RenderBoundary>
      </SessionProvider>
    </BrowserRouter>
  </QueryClientProvider>,
);
