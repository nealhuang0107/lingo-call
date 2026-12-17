import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { Avatar } from '../components/Avatar';
import { Layout } from '../components/Layout';
import { ShellHeader } from '../components/ShellHeader';
import type { Profile } from '../types/models';
import { getLanguageMeta } from '../utils/language';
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
  const { bundle, session, profile, loading, refreshSocial } = useApp();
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
      <Layout header={<ShellHeader title={t('addFriendTitle')} />}>
        <div className="page page--spacious">
          <div className="card center-box">...</div>
        </div>
      </Layout>
    );
  }

  if (!session) {
    return <Navigate to="/login" state={{ from: `/add/${code}` }} replace />;
  }

  const myLangMeta = getLanguageMeta(profile?.lang ?? 'zh-TW');
  const targetLangMeta = target ? getLanguageMeta(target.lang) : null;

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
    <Layout header={<ShellHeader title={t('addFriendTitle')} />}>
      <div className="page page--spacious">
        <article className="card request-card" data-testid="add-friend-card">
          {status === 'loading' && <p className="muted center-text">...</p>}

          {status === 'not_found' && (
            <div className="center-box">
              <p className="alert alert--error">{t('userNotFound')}</p>
              <Link to="/friends" className="btn btn--secondary btn--full">
                {t('backToFriends')}
              </Link>
            </div>
          )}

          {status === 'self' && (
            <div className="center-box">
              <p>{t('cannotAddSelf')}</p>
              <Link to="/friends" className="btn btn--secondary btn--full">
                {t('backToFriends')}
              </Link>
            </div>
          )}

          {status === 'blocked' && (
            <div className="center-box">
              <p className="alert alert--error">{t('cannotInviteBlocked')}</p>
              <Link to="/friends" className="btn btn--secondary btn--full">
                {t('backToFriends')}
              </Link>
            </div>
          )}

          {status === 'already_friends' && target && targetLangMeta && (
            <>
              <header className="request-card__head">
                <Avatar name={target.displayName} seed={target.id} size="header" />
                <div className="request-card__info">
                  <h2 className="request-card__title">{target.displayName}</h2>
                  <div className="request-card__meta">
                    <span className="lang-pill lang-pill--subtle">
                      <span className="lang-pill__region">{targetLangMeta.region}</span>{' '}
                      {targetLangMeta.nativeName}
                    </span>
                  </div>
                </div>
              </header>
              <div className="request-card__note">
                <p>{t('alreadyFriends')}</p>
              </div>
              <Link to={`/chat/${target.id}`} className="btn btn--primary btn--full">
                {t('goToChat')}
              </Link>
            </>
          )}

          {status === 'ready' && target && targetLangMeta && (
            <>
              <header className="request-card__head">
                <Avatar name={target.displayName} seed={target.id} size="header" />
                <div className="request-card__info">
                  <h2 className="request-card__title" data-testid="add-friend-prompt">
                    {t('addFriendPrompt', { name: target.displayName })}
                  </h2>
                  <div className="request-card__meta">
                    <span className="lang-pill lang-pill--subtle">
                      <span className="lang-pill__region">{targetLangMeta.region}</span>{' '}
                      {targetLangMeta.nativeName}
                    </span>
                  </div>
                </div>
              </header>

              <div className="request-card__note">
                <p>
                  {t('requestAutoTranslateNote', {
                    name: target.displayName,
                    lang: myLangMeta.nativeName,
                  })}
                </p>
              </div>

              <footer className="request-card__actions">
                <Link to="/friends" className="btn btn--secondary">
                  {t('cancel')}
                </Link>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={handleSend}
                  disabled={submitting}
                  data-testid="send-friend-request-btn"
                >
                  {t('sendRequest')}
                </button>
              </footer>
            </>
          )}

          {status === 'sent' && target && targetLangMeta && (
            <>
              <header className="request-card__head">
                <Avatar name={target.displayName} seed={target.id} size="header" />
                <div className="request-card__info">
                  <h2 className="request-card__title">{target.displayName}</h2>
                  <div className="request-card__meta">
                    <span className="lang-pill lang-pill--subtle">
                      <span className="lang-pill__region">{targetLangMeta.region}</span>{' '}
                      {targetLangMeta.nativeName}
                    </span>
                  </div>
                </div>
              </header>
              <p className="alert alert--success" data-testid="request-sent-notice">
                {t('requestSent')}
              </p>
              <Link to="/friends" className="btn btn--primary btn--full">
                {t('backToFriends')}
              </Link>
            </>
          )}
        </article>
      </div>
    </Layout>
  );
}
