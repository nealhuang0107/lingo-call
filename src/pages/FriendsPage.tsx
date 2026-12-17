import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { Avatar } from '../components/Avatar';
import { Layout } from '../components/Layout';

export function FriendsPage() {
  const { bundle, session, friends, friendRequests, onlineUserIds, refreshSocial } = useApp();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!session) return null;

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

  return (
    <Layout>
      <div className="page">
        <header className="page-header">
          <h1>{t('friendsTitle')}</h1>
          <Link to="/invite" className="btn btn--primary btn--sm" data-testid="invite-cta-btn">
            {t('goToInvite')}
          </Link>
        </header>

        {incoming.length > 0 && (
          <section className="card section" data-testid="incoming-requests-section">
            <h2 className="section__title">{t('requestsTitle')}</h2>
            <ul className="list">
              {incoming.map((req) => {
                const name = req.fromProfile?.displayName ?? 'User';
                return (
                  <li key={req.id} className="list-item" data-testid={`friend-request-${req.fromId}`}>
                    <div className="list-item__left">
                      <Avatar name={name} seed={req.fromId} />
                      <div>
                        <div className="list-item__title">{name}</div>
                        <div className="list-item__sub muted">{t('pending')}</div>
                      </div>
                    </div>
                    <div className="list-item__actions">
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        disabled={busyId === req.id}
                        onClick={() => handleRespond(req.id, 'accepted')}
                        data-testid="accept-request-btn"
                      >
                        {t('accept')}
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={busyId === req.id}
                        onClick={() => handleRespond(req.id, 'declined')}
                        data-testid="decline-request-btn"
                      >
                        {t('decline')}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section className="card section" data-testid="friends-list-section">
          {friends.length === 0 ? (
            <div className="empty-state">
              <p>{t('friendsEmpty')}</p>
              <Link to="/invite" className="btn btn--primary">
                {t('goToInvite')}
              </Link>
            </div>
          ) : (
            <ul className="list">
              {friends.map((friendship) => {
                const friend = friendship.friendProfile;
                if (!friend) return null;
                const isOnline = onlineUserIds.has(friend.id);
                return (
                  <li
                    key={friend.id}
                    className="list-item list-item--clickable"
                    onClick={() => navigate(`/chat/${friend.id}`)}
                    data-testid={`friend-item-${friend.id}`}
                  >
                    <div className="list-item__left">
                      <Avatar name={friend.displayName} seed={friend.id} online={isOnline} />
                      <div>
                        <div className="list-item__title">{friend.displayName}</div>
                        <div
                          className={`list-item__sub ${isOnline ? 'status-online' : 'muted'}`}
                          data-testid={`friend-status-${friend.id}`}
                        >
                          {isOnline ? t('online') : t('offline')}
                        </div>
                      </div>
                    </div>
                    <span className="btn btn--ghost btn--sm">{t('openChat')}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {outgoing.length > 0 && (
          <section className="card section">
            <h2 className="section__title">{t('sentRequestsTitle')}</h2>
            <ul className="list">
              {outgoing.map((req) => {
                const name = req.toProfile?.displayName ?? 'User';
                return (
                  <li key={req.id} className="list-item">
                    <div className="list-item__left">
                      <Avatar name={name} seed={req.toId} size="sm" />
                      <span className="list-item__title">{name}</span>
                    </div>
                    <span className="pill">{t('pending')}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </Layout>
  );
}
