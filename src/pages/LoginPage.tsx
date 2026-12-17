import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import {
  CopyIcon,
  ForumIcon,
  GoogleIcon,
  LockIcon,
  MailIcon,
  PersonIcon,
} from '../components/Icons';
import { Layout } from '../components/Layout';
import type { Language } from '../types/models';

export const POST_LOGIN_REDIRECT_KEY = 'lingo-call:post-login-redirect';

const LANG_OPTIONS: ReadonlyArray<{ code: Language; shortLabelKey: 'langZhShort' | 'langEn' | 'langVi' }> = [
  { code: 'zh-TW', shortLabelKey: 'langZhShort' },
  { code: 'en', shortLabelKey: 'langEn' },
  { code: 'vi', shortLabelKey: 'langVi' },
];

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
      <div className="login-page">
        <header className="login-topbar">
          <div className="badge-pill badge-pill--primary">
            <LockIcon size={15} />
            <span>{t('friendsOnlyBadge')}</span>
          </div>

          <div
            role="group"
            aria-label={t('loginLangLabel')}
            className="lang-pill-group"
            data-testid="login-lang-group"
          >
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                className={`lang-pill-group__btn ${lang === opt.code ? 'is-active' : ''}`}
                onClick={() => handleLanguageChange(opt.code)}
                aria-pressed={lang === opt.code}
                data-testid={`login-lang-${opt.code}`}
              >
                {t(opt.shortLabelKey)}
              </button>
            ))}
          </div>
        </header>

        <div className="login-main">
          <section className="login-hero">
            <div className="brand-mark" aria-hidden="true">
              <ForumIcon size={32} />
            </div>
            <h1 className="login-hero__title">{t('appName')}</h1>
            <p className="login-hero__tagline">{t('tagline')}</p>
            <div className="login-hero__langs" aria-hidden="true">
              <span className="lang-chip-subtle">{t('langZhTW')}</span>
              <span className="lang-chip-subtle">{t('langEn')}</span>
              <span className="lang-chip-subtle">{t('langVi')}</span>
            </div>
          </section>

          <article className="card card--elevated login-card">
            {isDemo ? (
              <form onSubmit={handleDemoSubmit} className="stack stack--md">
                <label htmlFor="demo-nickname" className="field">
                  <span className="field__label">{t('loginNicknameLabel')}</span>
                  <div className="input-icon-wrap">
                    <span className="input-icon-wrap__icon">
                      <PersonIcon size={20} />
                    </span>
                    <input
                      id="demo-nickname"
                      type="text"
                      className="input input--with-icon"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder={t('loginNicknamePlaceholder')}
                      autoFocus
                      maxLength={32}
                      data-testid="demo-nickname-input"
                    />
                  </div>
                  <span className="field__helper">{t('demoHint')}</span>
                </label>

                {error && <p className="alert alert--error">{error}</p>}

                <button
                  type="submit"
                  className="btn btn--primary btn--full"
                  disabled={submitting}
                  data-testid="demo-login-btn"
                >
                  {t('loginDemoButton')}
                </button>

                <div className="divider">
                  <span>{t('loginOr')}</span>
                </div>

                <button
                  type="button"
                  className="btn btn--secondary btn--full"
                  onClick={handleCopySecondTabUrl}
                >
                  <CopyIcon size={16} />
                  <span>{copiedSecondUrl ? t('copied') : t('demoCopySecondTab')}</span>
                </button>

                <p className="field__helper field__helper--center">{t('demoSwitchHint')}</p>
              </form>
            ) : (
              <div className="stack stack--lg">
                <form onSubmit={handleMagicLink} className="stack stack--md">
                  <label htmlFor="login-email" className="field">
                    <span className="field__label">{t('loginEmailLabel')}</span>
                    <div className="input-icon-wrap">
                      <span className="input-icon-wrap__icon">
                        <MailIcon size={20} />
                      </span>
                      <input
                        id="login-email"
                        type="email"
                        inputMode="email"
                        className="input input--with-icon"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={t('loginEmailPlaceholder')}
                        required
                        data-testid="magic-link-email"
                      />
                    </div>
                    <span className="field__helper">{t('loginMagicLinkHelper')}</span>
                  </label>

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
                  className="btn btn--secondary btn--full"
                  onClick={handleGoogleLogin}
                  disabled={submitting}
                  data-testid="google-login-btn"
                >
                  <GoogleIcon size={16} />
                  <span>{t('loginGoogleButton')}</span>
                </button>
              </div>
            )}
          </article>
        </div>

        <footer className="login-footer">
          <p className="login-footer__note">{t('loginTrustNote')}</p>
          <Link to="/privacy" className="link">
            {t('privacyTitle')}
          </Link>
        </footer>
      </div>
    </Layout>
  );
}
