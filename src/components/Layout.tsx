import React from 'react';
import { NavLink } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { DemoBanner } from './DemoBanner';
import { IncomingCallModal } from './IncomingCallModal';

interface LayoutProps {
  children: React.ReactNode;
  hideNav?: boolean;
  fullHeight?: boolean;
}

export function Layout({ children, hideNav = false, fullHeight = false }: LayoutProps) {
  const { session, friendRequests } = useApp();
  const { t } = useI18n();

  const incomingCount = session
    ? friendRequests.filter((r) => r.toId === session.userId && r.status === 'pending').length
    : 0;

  return (
    <div className={`app-shell ${fullHeight ? 'app-shell--full' : ''}`}>
      <DemoBanner />
      <main className={`app-main ${fullHeight ? 'app-main--full' : ''}`}>{children}</main>

      {!hideNav && session && (
        <nav className="bottom-nav" aria-label="Main navigation">
          <NavLink
            to="/friends"
            className={({ isActive }) => `bottom-nav__item ${isActive ? 'is-active' : ''}`}
            data-testid="nav-friends"
          >
            <span>{t('navFriends')}</span>
            {incomingCount > 0 && (
              <span className="nav-badge" data-testid="requests-badge">
                {incomingCount}
              </span>
            )}
          </NavLink>
          <NavLink
            to="/invite"
            className={({ isActive }) => `bottom-nav__item ${isActive ? 'is-active' : ''}`}
            data-testid="nav-invite"
          >
            <span>{t('navInvite')}</span>
          </NavLink>
          <NavLink
            to="/privacy"
            className={({ isActive }) => `bottom-nav__item ${isActive ? 'is-active' : ''}`}
            data-testid="nav-privacy"
          >
            <span>{t('navPrivacy')}</span>
          </NavLink>
          <NavLink
            to="/settings"
            className={({ isActive }) => `bottom-nav__item ${isActive ? 'is-active' : ''}`}
            data-testid="nav-settings"
          >
            <span>{t('navSettings')}</span>
          </NavLink>
        </nav>
      )}

      <IncomingCallModal />
    </div>
  );
}
