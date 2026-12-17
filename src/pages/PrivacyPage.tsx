import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { LanguageSelect } from '../components/LanguageSelect';
import { Layout } from '../components/Layout';

export function PrivacyPage() {
  const { session } = useApp();
  const { lang, setLang, t } = useI18n();

  return (
    <Layout hideNav={!session}>
      <div className="page">
        <header className="page-header">
          <h1>{t('privacyTitle')}</h1>
          <div style={{ width: '130px' }}>
            <LanguageSelect value={lang} onChange={setLang} testId="privacy-lang-select" />
          </div>
        </header>

        <article className="card privacy-article" data-testid="privacy-article">
          <p className="privacy-intro">{t('privacyIntro')}</p>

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
              <Link to="/login" className="btn btn--primary">
                {t('loginTitle')}
              </Link>
            </div>
          )}
        </article>
      </div>
    </Layout>
  );
}
