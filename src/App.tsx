import React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { I18nProvider } from './context/I18nContext';
import { AppProvider, useApp } from './context/AppContext';
import { LoginPage } from './pages/LoginPage';
import { FriendsPage } from './pages/FriendsPage';
import { RequestsPage } from './pages/RequestsPage';
import { InvitePage } from './pages/InvitePage';
import { AddFriendPage } from './pages/AddFriendPage';
import { ChatPage } from './pages/ChatPage';
import { SettingsPage } from './pages/SettingsPage';
import { PrivacyPage } from './pages/PrivacyPage';

function RequireAuth({ children }: { children: React.ReactElement }) {
  const { session, loading } = useApp();
  if (loading) {
    return <div className="loading-screen">Loading…</div>;
  }
  if (!session) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function AppRoutes() {
  const { session, loading } = useApp();

  if (loading) {
    return <div className="loading-screen">Loading…</div>;
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={session ? <Navigate to="/friends" replace /> : <LoginPage />}
      />
      <Route
        path="/friends"
        element={
          <RequireAuth>
            <FriendsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/requests"
        element={
          <RequireAuth>
            <RequestsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/invite"
        element={
          <RequireAuth>
            <InvitePage />
          </RequireAuth>
        }
      />
      <Route path="/add/:code" element={<AddFriendPage />} />
      <Route
        path="/chat/:friendId"
        element={
          <RequireAuth>
            <ChatPage />
          </RequireAuth>
        }
      />
      <Route
        path="/settings"
        element={
          <RequireAuth>
            <SettingsPage />
          </RequireAuth>
        }
      />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route
        path="*"
        element={<Navigate to={session ? '/friends' : '/login'} replace />}
      />
    </Routes>
  );
}

export function App() {
  return (
    <I18nProvider>
      <AppProvider>
        <HashRouter>
          <AppRoutes />
        </HashRouter>
      </AppProvider>
    </I18nProvider>
  );
}

export default App;
