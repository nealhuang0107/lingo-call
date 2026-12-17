import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { ArrowBackIcon, ShieldCheckIcon } from '../components/Icons';
import { Layout } from '../components/Layout';
import type { Language } from '../types/models';

const LANG_OPTIONS: ReadonlyArray<{ code: Language; shortLabelKey: 'langZhShort' | 'langEn' | 'langVi' }> = [
  { code: 'zh-TW', shortLabelKey: 'langZhShort' },
  { code: 'en', shortLabelKey: 'langEn' },
  { code: 'vi', shortLabelKey: 'langVi' },
];

export function PrivacyPage() {
  const { session } = useApp();
  const { lang, setLang, t } = useI18n();
  const navigate = useNavigate();

  return (
    <Layout hideNav={!session}>
      <div className="page">
        <header className="privacy-header">
          <div className="privacy-header__left">
            <button
              type="button"
              className="icon-btn"
              onClick={() => navigate(session ? '/settings' : '/login')}
              aria-label={t('chatBack')}
            >
              <ArrowBackIcon size={22} />
            </button>
            <h1 className="privacy-header__title">{t('privacyTitle')}</h1>
          </div>

          <div role="group" aria-label={t('languageLabel')} className="lang-pill-group">
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                className={`lang-pill-group__btn ${lang === opt.code ? 'is-active' : ''}`}
                onClick={() => setLang(opt.code)}
                aria-pressed={lang === opt.code}
                data-testid={`privacy-lang-${opt.code}`}
              >
                {t(opt.shortLabelKey)}
              </button>
            ))}
          </div>
        </header>

        <div className="privacy-callout">
          <span className="privacy-callout__icon">
            <ShieldCheckIcon size={20} />
          </span>
          <p className="privacy-callout__text">{t('privacyIntro')}</p>
        </div>

        <article className="card privacy-article" data-testid="privacy-article">
          <section className="privacy-block">
            <h2>{t('privacyWhatTitle')}</h2>
            <p>{t('privacyWhatBody')}</p>
          </section>

          <section className="privacy-block">
            <h2>{t('privacyHowLongTitle')}</h2>
            <p>{t('privacyHowLongBody')}</p>
          </section>

          <section className="privacy-block">
            <h2>{t('privacyTranslateTitle')}</h2>
            <p>{t('privacyTranslateBody')}</p>
          </section>

          <section className="privacy-block">
            <h2>{t('privacyVideoTitle')}</h2>
            <p>{t('privacyVideoBody')}</p>
          </section>

          <section className="privacy-block">
            <h2>{t('privacyRlsTitle')}</h2>
            <p>{t('privacyRlsBody')}</p>
          </section>

          {!session && (
            <div className="privacy-back">
              <Link to="/login" className="btn btn--primary btn--full">
                {t('loginTitle')}
              </Link>
            </div>
          )}
        </article>
      </div>
    </Layout>
  );
}
