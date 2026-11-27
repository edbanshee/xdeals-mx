import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { CurationProvider } from './contexts/CurationContext.tsx';
import { UserListsProvider } from './contexts/UserListsContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <UserListsProvider>
      <CurationProvider>
        <App />
      </CurationProvider>
    </UserListsProvider>
  </ErrorBoundary>
);
