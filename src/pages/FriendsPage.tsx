import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { Avatar } from '../components/Avatar';
import { Layout } from '../components/Layout';
import { ShellHeader } from '../components/ShellHeader';
import {
  formatFriendListTime,
  formatRelativeTime,
  getLanguageMeta,
} from '../utils/language';
import { buildRoomId } from '../utils/roomId';

export function FriendsPage() {
  const {
    bundle,
    session,
    profile,
    friends,
    friendRequests,
    onlineUserIds,
    roomSummaries,
    refreshSocial,
  } = useApp();
  const { lang: uiLang, t } = useI18n();
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!session || !profile) return null;

  const myLangMeta = getLanguageMeta(profile.lang);
  const incoming = friendRequests.filter(
    (r) => r.toId === session.userId && r.status === 'pending',
  );

  const onlineFriendsCount = friends.filter(
    (f) => f.friendProfile && onlineUserIds.has(f.friendProfile.id),
  ).length;

  const handleRespond = async (requestId: string, action: 'accepted' | 'declined') => {
    setBusyId(requestId);
    try {
      await bundle.backend.friends.respondFriendRequest(requestId, session.userId, action);
      await refreshSocial();
    } finally {
      setBusyId(null);
    }
  };

  const formatSystemBody = (body: string): string => {
    if (body === 'missed_call') return t('systemMissedCall');
    if (body === 'call_declined') return t('systemCallDeclined');
    return body;
  };

  return (
    <Layout
      header={
        <ShellHeader
          title={profile.displayName}
          badge={
            <span className="lang-pill lang-pill--primary">{myLangMeta.shortCode}</span>
          }
          subtitle={t('autoTranslatingTo', { lang: myLangMeta.nativeName })}
        />
      }
    >
      <div className="page">
        {incoming.length > 0 && (
          <section className="stack stack--md" data-testid="incoming-requests-section">
            <div className="section-head">
              <h2 className="section-head__title">
                {t('requestsTitle')} ({incoming.length})
              </h2>
              <Link to="/requests" className="section-head__link">
                {t('navRequests')}
              </Link>
            </div>
            <div className="stack stack--sm">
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
                        <h3 className="request-card__title">
                          {t('wantsToBeFriend', { name })}
                        </h3>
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
            </div>
          </section>
        )}

        <section className="stack stack--md" data-testid="friends-list-section">
          <div className="section-head">
            <h2 className="section-head__title">
              {t('friendsCount', { count: friends.length })}
            </h2>
            <span className="section-head__meta">
              {t('onlineNowCount', { count: onlineFriendsCount })}
            </span>
          </div>

          {friends.length === 0 ? (
            <div className="card empty-state">
              <p className="empty-state__text">{t('friendsEmpty')}</p>
              <Link to="/invite" className="btn btn--primary" data-testid="invite-cta-btn">
                {t('goToInvite')}
              </Link>
            </div>
          ) : (
            <div className="stack stack--sm">
              {friends.map((friendship) => {
                const friend = friendship.friendProfile;
                if (!friend) return null;
                const isOnline = onlineUserIds.has(friend.id);
                const friendMeta = getLanguageMeta(friend.lang);
                const roomId = buildRoomId(profile.id, friend.id);
                const summary = roomSummaries[roomId];
                const lastMsg = summary?.lastMessage ?? null;
                const unreadCount = summary?.unreadCount ?? 0;

                const previewText = lastMsg
                  ? lastMsg.lang === 'system'
                    ? formatSystemBody(lastMsg.body)
                    : (summary?.lastMessagePreview ?? lastMsg.body)
                  : isOnline
                    ? t('online')
                    : t('offline');

                const timeText = lastMsg
                  ? formatFriendListTime(lastMsg.createdAt, uiLang, t('yesterday'))
                  : '';

                return (
                  <button
                    key={friend.id}
                    type="button"
                    className="friend-card"
                    onClick={() => navigate(`/chat/${friend.id}`)}
                    data-testid={`friend-item-${friend.id}`}
                  >
                    <Avatar name={friend.displayName} seed={friend.id} size="md" online={isOnline} />

                    <div className="friend-card__body">
                      <div className="friend-card__top">
                        <div className="friend-card__identity">
                          <span className="friend-card__name">{friend.displayName}</span>
                          <span className="lang-pill lang-pill--subtle">
                            <span className="lang-pill__region">{friendMeta.region}</span>{' '}
                            {friendMeta.compactLabel}
                          </span>
                        </div>
                        {timeText && (
                          <span className="friend-card__time tabular-nums">{timeText}</span>
                        )}
                      </div>

                      <div className="friend-card__bottom">
                        <p
                          className={`friend-card__preview ${
                            unreadCount > 0 ? 'friend-card__preview--unread' : ''
                          } ${!lastMsg && isOnline ? 'status-online' : ''}`}
                          data-testid={`friend-status-${friend.id}`}
                        >
                          {previewText}
                        </p>
                        {unreadCount > 0 && (
                          <span
                            className="unread-badge tabular-nums"
                            role="status"
                            aria-label={t('unreadMessagesAria', { count: unreadCount })}
                            data-testid={`unread-badge-${friend.id}`}
                          >
                            {unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </Layout>
  );
}
