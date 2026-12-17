import React from 'react';
import { NavLink } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { DemoBanner } from './DemoBanner';
import { GroupIcon, PersonAddIcon, QrCodeIcon, SettingsIcon } from './Icons';
import { IncomingCallModal } from './IncomingCallModal';

interface LayoutProps {
  children: React.ReactNode;
  hideNav?: boolean;
  fullHeight?: boolean;
  header?: React.ReactNode;
}

export function Layout({ children, hideNav = false, fullHeight = false, header }: LayoutProps) {
  const { session, friendRequests } = useApp();
  const { t } = useI18n();

  const incomingCount = session
    ? friendRequests.filter((r) => r.toId === session.userId && r.status === 'pending').length
    : 0;

  return (
    <div className={`app-shell ${fullHeight ? 'app-shell--full' : ''}`}>
      <DemoBanner />
      <div className={`app-frame ${fullHeight ? 'app-frame--full' : ''}`}>
        {header}
        <main
          className={`app-main ${fullHeight ? 'app-main--full' : ''} ${
            !hideNav && session ? 'app-main--with-nav' : ''
          }`}
        >
          {children}
        </main>
      </div>

      {!hideNav && session && (
        <nav className="bottom-nav" aria-label="Primary navigation">
          <div className="bottom-nav__inner">
            <NavLink
              to="/friends"
              className={({ isActive }) => `bottom-nav__item ${isActive ? 'is-active' : ''}`}
              data-testid="nav-friends"
            >
              {({ isActive }) => (
                <>
                  <GroupIcon size={22} filled={isActive} />
                  <span className="bottom-nav__label">{t('navFriends')}</span>
                </>
              )}
            </NavLink>

            <NavLink
              to="/requests"
              className={({ isActive }) => `bottom-nav__item ${isActive ? 'is-active' : ''}`}
              data-testid="nav-requests"
            >
              {({ isActive }) => (
                <>
                  <span className="bottom-nav__icon-wrap">
                    <PersonAddIcon size={22} filled={isActive} />
                    {incomingCount > 0 && (
                      <span
                        className="nav-dot"
                        data-testid="requests-badge"
                        aria-label={t('pendingRequestsCount', { count: incomingCount })}
                      />
                    )}
                  </span>
                  <span className="bottom-nav__label">{t('navRequests')}</span>
                </>
              )}
            </NavLink>

            <NavLink
              to="/invite"
              className={({ isActive }) => `bottom-nav__item ${isActive ? 'is-active' : ''}`}
              data-testid="nav-invite"
            >
              {({ isActive }) => (
                <>
                  <QrCodeIcon size={22} filled={isActive} />
                  <span className="bottom-nav__label">{t('navInvite')}</span>
                </>
              )}
            </NavLink>

            <NavLink
              to="/settings"
              className={({ isActive }) => `bottom-nav__item ${isActive ? 'is-active' : ''}`}
              data-testid="nav-settings"
            >
              {({ isActive }) => (
                <>
                  <SettingsIcon size={22} filled={isActive} />
                  <span className="bottom-nav__label">{t('navSettings')}</span>
                </>
              )}
            </NavLink>
          </div>
        </nav>
      )}

      <IncomingCallModal />
    </div>
  );
}
