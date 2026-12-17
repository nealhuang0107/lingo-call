import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { Avatar } from '../components/Avatar';
import { Layout } from '../components/Layout';
import type { Profile } from '../types/models';
import { POST_LOGIN_REDIRECT_KEY } from './LoginPage';

type AddStatus =
  | 'loading'
  | 'not_found'
  | 'self'
  | 'already_friends'
  | 'blocked'
  | 'ready'
  | 'sent';

export function AddFriendPage() {
  const { code = '' } = useParams<{ code: string }>();
  const { bundle, session, loading, refreshSocial } = useApp();
  const { t } = useI18n();

  const [target, setTarget] = useState<Profile | null>(null);
  const [status, setStatus] = useState<AddStatus>('loading');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!session) {
      try {
        window.sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, `/add/${code}`);
      } catch {
        // ignore
      }
      return;
    }

    let active = true;
    setStatus('loading');

    (async () => {
      try {
        const found = await bundle.backend.profiles.getProfileByFriendCode(code);
        if (!active) return;
        if (!found) {
          setStatus('not_found');
          return;
        }
        setTarget(found);
        if (found.id === session.userId) {
          setStatus('self');
          return;
        }
        const already = await bundle.backend.friends.areFriends(session.userId, found.id);
        if (!active) return;
        if (already) {
          setStatus('already_friends');
          return;
        }
        const blocked = await bundle.backend.friends.isBlockedBetween(session.userId, found.id);
        if (!active) return;
        if (blocked) {
          setStatus('blocked');
          return;
        }
        const requests = await bundle.backend.friends.listFriendRequests(session.userId);
        if (!active) return;
        const alreadySent = requests.some(
          (r) => r.fromId === session.userId && r.toId === found.id && r.status === 'pending',
        );
        if (alreadySent) {
          setStatus('sent');
          return;
        }
        setStatus('ready');
      } catch {
        if (active) setStatus('not_found');
      }
    })();

    return () => {
      active = false;
    };
  }, [bundle, code, loading, session]);

  if (loading) {
    return (
      <Layout>
        <div className="page">
          <div className="card center-box">...</div>
        </div>
      </Layout>
    );
  }

  if (!session) {
    return <Navigate to="/login" state={{ from: `/add/${code}` }} replace />;
  }

  const handleSend = async () => {
    if (!target) return;
    setSubmitting(true);
    try {
      await bundle.backend.friends.sendFriendRequest(session.userId, target.id);
      await refreshSocial();
      setStatus('sent');
    } catch {
      setStatus('blocked');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout>
      <div className="page">
        <header className="page-header">
          <h1>{t('addFriendTitle')}</h1>
        </header>

        <section className="card center-box" data-testid="add-friend-card">
          {status === 'loading' && <p className="muted">...</p>}

          {status === 'not_found' && (
            <>
              <p className="alert alert--error">{t('userNotFound')}</p>
              <Link to="/friends" className="btn btn--ghost">
                {t('backToFriends')}
              </Link>
            </>
          )}

          {status === 'self' && (
            <>
              <p>{t('cannotAddSelf')}</p>
              <Link to="/friends" className="btn btn--ghost">
                {t('backToFriends')}
              </Link>
            </>
          )}

          {status === 'blocked' && (
            <>
              <p className="alert alert--error">{t('cannotInviteBlocked')}</p>
              <Link to="/friends" className="btn btn--ghost">
                {t('backToFriends')}
              </Link>
            </>
          )}

          {status === 'already_friends' && target && (
            <>
              <Avatar name={target.displayName} seed={target.id} size="lg" />
              <p>{t('alreadyFriends')}</p>
              <Link to={`/chat/${target.id}`} className="btn btn--primary">
                {t('goToChat')}
              </Link>
            </>
          )}

          {status === 'ready' && target && (
            <>
              <Avatar name={target.displayName} seed={target.id} size="lg" />
              <h2 data-testid="add-friend-prompt">
                {t('addFriendPrompt', { name: target.displayName })}
              </h2>
              <button
                type="button"
                className="btn btn--primary"
                onClick={handleSend}
                disabled={submitting}
                data-testid="send-friend-request-btn"
              >
                {t('sendRequest')}
              </button>
            </>
          )}

          {status === 'sent' && target && (
            <>
              <Avatar name={target.displayName} seed={target.id} size="lg" />
              <p className="alert alert--success" data-testid="request-sent-notice">
                {t('requestSent')}
              </p>
              <Link to="/friends" className="btn btn--primary">
                {t('backToFriends')}
              </Link>
            </>
          )}
        </section>
      </div>
    </Layout>
  );
}
