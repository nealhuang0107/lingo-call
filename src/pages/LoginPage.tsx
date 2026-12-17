import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { LanguageSelect } from '../components/LanguageSelect';
import { Layout } from '../components/Layout';
import type { Language } from '../types/models';

export const POST_LOGIN_REDIRECT_KEY = 'lingo-call:post-login-redirect';

export function LoginPage() {
  const { bundle, signInDemo } = useApp();
  const { lang, setLang, t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();

  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copiedSecondUrl, setCopiedSecondUrl] = useState(false);

  const isDemo = bundle.env.isDemoMode;

  const getPostLoginTarget = (): string => {
    const stateFrom = (location.state as { from?: string } | null)?.from;
    if (stateFrom && stateFrom !== '/login') return stateFrom;
    try {
      const saved = window.sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY);
      if (saved) {
        window.sessionStorage.removeItem(POST_LOGIN_REDIRECT_KEY);
        return saved;
      }
    } catch {
      // ignore
    }
    return '/friends';
  };

  const handleLanguageChange = (nextLang: Language) => {
    setLang(nextLang);
  };

  const handleDemoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!nickname.trim()) {
      setError(t('nicknameRequired'));
      return;
    }
    setSubmitting(true);
    try {
      await signInDemo(nickname.trim(), lang);
      navigate(getPostLoginTarget(), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!email.trim() || !bundle.backend.auth.signInWithMagicLink) return;
    setSubmitting(true);
    try {
      await bundle.backend.auth.signInWithMagicLink(email.trim());
      setInfo(t('loginEmailSent'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send link');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    if (!bundle.backend.auth.signInWithGoogle) return;
    setSubmitting(true);
    try {
      await bundle.backend.auth.signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google login failed');
      setSubmitting(false);
    }
  };

  const handleCopySecondTabUrl = async () => {
    const secondUrl = `${window.location.origin}${window.location.pathname}?as=friend2`;
    try {
      await navigator.clipboard.writeText(secondUrl);
      setCopiedSecondUrl(true);
      setTimeout(() => setCopiedSecondUrl(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <Layout hideNav>
      <div className="auth-page">
        <div className="card auth-card">
          <div className="auth-card__brand">
            <div className="brand-mark" aria-hidden="true">
              LC
            </div>
            <h1>{t('loginTitle')}</h1>
            <p className="muted">{t('tagline')}</p>
          </div>

          <div className="field">
            <label htmlFor="login-lang" className="field__label">
              {t('loginLangLabel')}
            </label>
            <LanguageSelect
              id="login-lang"
              value={lang}
              onChange={handleLanguageChange}
              testId="login-lang-select"
            />
          </div>

          {isDemo ? (
            <form onSubmit={handleDemoSubmit} className="stack">
              <div className="field">
                <label htmlFor="demo-nickname" className="field__label">
                  {t('loginNicknameLabel')}
                </label>
                <input
                  id="demo-nickname"
                  type="text"
                  className="input"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder={t('loginNicknamePlaceholder')}
                  autoFocus
                  maxLength={32}
                  data-testid="demo-nickname-input"
                />
              </div>

              {error && <p className="alert alert--error">{error}</p>}

              <button
                type="submit"
                className="btn btn--primary btn--full"
                disabled={submitting}
                data-testid="demo-login-btn"
              >
                {t('loginDemoButton')}
              </button>

              <div className="info-box">
                <p>{t('demoHint')}</p>
                <p className="muted">{t('demoSwitchHint')}</p>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={handleCopySecondTabUrl}
                >
                  {copiedSecondUrl ? t('copied') : t('demoCopySecondTab')}
                </button>
              </div>
            </form>
          ) : (
            <div className="stack">
              <form onSubmit={handleMagicLink} className="stack">
                <div className="field">
                  <label htmlFor="login-email" className="field__label">
                    {t('loginEmailLabel')}
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    className="input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('loginEmailPlaceholder')}
                    required
                    data-testid="magic-link-email"
                  />
                </div>

                {error && <p className="alert alert--error">{error}</p>}
                {info && <p className="alert alert--success">{info}</p>}

                <button
                  type="submit"
                  className="btn btn--primary btn--full"
                  disabled={submitting}
                  data-testid="magic-link-btn"
                >
                  {t('loginEmailButton')}
                </button>
              </form>

              <div className="divider">
                <span>{t('loginOr')}</span>
              </div>

              <button
                type="button"
                className="btn btn--outline btn--full"
                onClick={handleGoogleLogin}
                disabled={submitting}
                data-testid="google-login-btn"
              >
                {t('loginGoogleButton')}
              </button>
            </div>
          )}

          <div className="auth-card__footer">
            <Link to="/privacy" className="link">
              {t('privacyTitle')}
            </Link>
          </div>
        </div>
      </div>
    </Layout>
  );
}
