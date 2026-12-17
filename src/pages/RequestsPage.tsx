import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { Avatar } from '../components/Avatar';
import { Layout } from '../components/Layout';
import { ShellHeader } from '../components/ShellHeader';
import { formatRelativeTime, getLanguageMeta } from '../utils/language';

export function RequestsPage() {
  const { bundle, session, profile, friendRequests, refreshSocial } = useApp();
  const { t } = useI18n();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!session || !profile) return null;

  const myLangMeta = getLanguageMeta(profile.lang);
  const incoming = friendRequests.filter(
    (r) => r.toId === session.userId && r.status === 'pending',
  );
  const outgoing = friendRequests.filter(
    (r) => r.fromId === session.userId && r.status === 'pending',
  );

  const handleRespond = async (requestId: string, action: 'accepted' | 'declined') => {
    setBusyId(requestId);
    try {
      await bundle.backend.friends.respondFriendRequest(requestId, session.userId, action);
      await refreshSocial();
    } finally {
      setBusyId(null);
    }
  };

  const subtitle =
    incoming.length === 1
      ? t('pendingRequestSingle')
      : t('pendingRequestsCount', { count: incoming.length });

  return (
    <Layout header={<ShellHeader title={t('requestsTitle')} subtitle={subtitle} />}>
      <div className="page page--spacious">
        <section className="stack stack--lg" data-testid="incoming-requests-section">
          {incoming.length === 0 ? (
            <div className="card empty-state">
              <p className="empty-state__text">{t('requestsEmpty')}</p>
              <Link to="/invite" className="btn btn--primary">
                {t('goToInvite')}
              </Link>
            </div>
          ) : (
            <>
              {incoming.map((req) => {
                const name = req.fromProfile?.displayName ?? 'User';
                const fromMeta = getLanguageMeta(req.fromProfile?.lang ?? 'en');
                const relTime = formatRelativeTime(req.createdAt, {
                  justNow: t('timeJustNow'),
                  minutesAgo: (n) => t('timeMinutesAgo', { n }),
                  hoursAgo: (n) => t('timeHoursAgo', { n }),
                  daysAgo: (n) => t('timeDaysAgo', { n }),
                });

                return (
                  <article
                    key={req.id}
                    className="card request-card"
                    data-testid={`friend-request-${req.fromId}`}
                  >
                    <header className="request-card__head">
                      <Avatar name={name} seed={req.fromId} size="header" />
                      <div className="request-card__info">
                        <h2 className="request-card__title">
                          {t('wantsToBeFriend', { name })}
                        </h2>
                        <div className="request-card__meta">
                          <span className="lang-pill lang-pill--subtle">
                            <span className="lang-pill__region">{fromMeta.region}</span>{' '}
                            {fromMeta.nativeName}
                          </span>
                          <span className="request-card__time">{relTime}</span>
                        </div>
                      </div>
                    </header>

                    <div className="request-card__note">
                      <p>
                        {t('requestAutoTranslateNote', {
                          name,
                          lang: myLangMeta.nativeName,
                        })}
                      </p>
                    </div>

                    <footer className="request-card__actions">
                      <button
                        type="button"
                        className="btn btn--secondary"
                        disabled={busyId === req.id}
                        onClick={() => handleRespond(req.id, 'declined')}
                        data-testid="decline-request-btn"
                      >
                        {t('decline')}
                      </button>
                      <button
                        type="button"
                        className="btn btn--primary"
                        disabled={busyId === req.id}
                        onClick={() => handleRespond(req.id, 'accepted')}
                        data-testid="accept-request-btn"
                      >
                        {t('accept')}
                      </button>
                    </footer>
                  </article>
                );
              })}

              <p className="quiet-footnote">{t('declineQuietlyNote')}</p>
            </>
          )}
        </section>

        {outgoing.length > 0 && (
          <section className="stack stack--sm">
            <h2 className="settings-section-label">{t('sentRequestsTitle')}</h2>
            <div className="stack stack--sm">
              {outgoing.map((req) => {
                const name = req.toProfile?.displayName ?? 'User';
                const toMeta = getLanguageMeta(req.toProfile?.lang ?? 'en');
                return (
                  <div key={req.id} className="card outgoing-card">
                    <div className="outgoing-card__left">
                      <Avatar name={name} seed={req.toId} size="sm" />
                      <div className="outgoing-card__meta">
                        <span className="outgoing-card__name">{name}</span>
                        <span className="lang-pill lang-pill--subtle">
                          <span className="lang-pill__region">{toMeta.region}</span>{' '}
                          {toMeta.compactLabel}
                        </span>
                      </div>
                    </div>
                    <span className="lang-pill lang-pill--subtle">{t('pending')}</span>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </Layout>
  );
}
