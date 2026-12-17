import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { Avatar } from '../components/Avatar';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  BlockIcon,
  ChevronRightIcon,
  DeleteSweepIcon,
  LogoutIcon,
  OpenInNewIcon,
  PersonRemoveIcon,
  ShieldIcon,
} from '../components/Icons';
import { Layout } from '../components/Layout';
import { ShellHeader } from '../components/ShellHeader';
import {
  RETENTION_OPTIONS,
  SUPPORTED_LANGUAGES,
  type Language,
  type RetentionDays,
} from '../types/models';

const LANG_LABEL_KEY: Record<Language, 'langZhTW' | 'langEn' | 'langVi'> = {
  'zh-TW': 'langZhTW',
  en: 'langEn',
  vi: 'langVi',
};

export function SettingsPage() {
  const {
    profile,
    blocks,
    retentionDays,
    ringtoneEnabled,
    theme,
    updateProfile,
    setRetentionDays,
    setRingtoneEnabled,
    setTheme,
    unblockUser,
    deleteAllMyMessages,
    deleteAccount,
    signOut,
  } = useApp();
  const { t } = useI18n();

  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [savedNotice, setSavedNotice] = useState(false);
  const [deletedNotice, setDeletedNotice] = useState(false);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [confirmKind, setConfirmKind] = useState<'messages' | 'account' | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
    }
  }, [profile]);

  if (!profile) return null;

  const isNameDirty = displayName.trim().length > 0 && displayName.trim() !== profile.displayName;

  const handleSaveName = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed || trimmed === profile.displayName) return;
    await updateProfile({ displayName: trimmed });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleSelectLanguage = async (nextLang: Language) => {
    if (nextLang === profile.lang) return;
    await updateProfile({ lang: nextLang });
  };

  const handleDangerConfirm = async () => {
    const kind = confirmKind;
    setConfirmKind(null);
    if (kind === 'messages') {
      await deleteAllMyMessages();
      setDeletedNotice(true);
      setTimeout(() => setDeletedNotice(false), 3000);
    } else if (kind === 'account') {
      await deleteAccount();
    }
  };

  const formatRetentionOption = (days: RetentionDays): string => {
    if (days === 1) return t('retentionDaySingle');
    return t('retentionDaysOption', { days });
  };

  return (
    <Layout
      header={<ShellHeader title={t('settingsTitle')} subtitle={t('settingsSubtitle')} />}
    >
      <div className="page page--compact">
        {/* Profile & Language */}
        <section className="settings-section">
          <h2 className="settings-section-label">{t('profileAndLangSection')}</h2>
          <article className="card settings-card">
            <form onSubmit={handleSaveName} className="field">
              <div className="field__label-row">
                <label htmlFor="settings-name" className="field__label">
                  {t('displayNameLabel')}
                </label>
                {savedNotice && <span className="status-online">{t('saved')}</span>}
              </div>
              <div className="settings-name-row">
                <input
                  id="settings-name"
                  type="text"
                  className="input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  onBlur={() => {
                    if (isNameDirty) handleSaveName().catch(() => {});
                  }}
                  maxLength={32}
                  data-testid="settings-name-input"
                />
                {isNameDirty && (
                  <button
                    type="submit"
                    className="btn btn--primary btn--sm"
                    data-testid="save-profile-btn"
                  >
                    {t('saveProfile')}
                  </button>
                )}
              </div>
            </form>

            <div className="field">
              <span className="field__label">{t('languageLabel')}</span>
              <div
                role="group"
                aria-label={t('languageLabel')}
                className="segmented-grid"
                data-testid="settings-lang-group"
              >
                {SUPPORTED_LANGUAGES.map((code) => (
                  <button
                    key={code}
                    type="button"
                    className={`segmented-grid__btn ${profile.lang === code ? 'is-active' : ''}`}
                    onClick={() => handleSelectLanguage(code)}
                    aria-pressed={profile.lang === code}
                    data-testid={`settings-lang-${code}`}
                  >
                    {t(LANG_LABEL_KEY[code])}
                  </button>
                ))}
              </div>
            </div>

            <div className="settings-row settings-row--divided">
              <div className="settings-row__text">
                <span className="settings-row__title">{t('darkModeLabel')}</span>
                <span className="settings-row__sub">{t('darkModeSubtitle')}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={theme === 'dark'}
                aria-label={t('darkModeLabel')}
                className={`switch ${theme === 'dark' ? 'is-on' : ''}`}
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                data-testid="dark-mode-toggle"
              >
                <span className="switch__knob" />
              </button>
            </div>
          </article>
        </section>

        {/* Privacy & Safety */}
        <section className="settings-section">
          <h2 className="settings-section-label">{t('privacySafetySection')}</h2>
          <article className="card settings-card">
            <div className="field">
              <span className="field__label">{t('retentionSection')}</span>
              <div
                role="radiogroup"
                aria-label={t('retentionSection')}
                className="segmented-grid"
              >
                {RETENTION_OPTIONS.map((days) => (
                  <button
                    key={days}
                    type="button"
                    className={`segmented-grid__btn ${retentionDays === days ? 'is-active' : ''}`}
                    onClick={() => setRetentionDays(days)}
                    aria-pressed={retentionDays === days}
                    data-testid={`retention-${days}`}
                  >
                    {formatRetentionOption(days)}
                  </button>
                ))}
              </div>
            </div>

            <div className="settings-row settings-row--divided">
              <div className="settings-row__text">
                <span className="settings-row__title">{t('ringtoneToggleLabel')}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={ringtoneEnabled}
                aria-label={t('ringtoneToggleLabel')}
                className={`switch ${ringtoneEnabled ? 'is-on' : ''}`}
                onClick={() => setRingtoneEnabled(!ringtoneEnabled)}
                data-testid="ringtone-checkbox"
              >
                <span className="switch__knob" />
              </button>
            </div>

            <div className="settings-row-group settings-row--divided">
              <button
                type="button"
                className="settings-link-row"
                onClick={() => setBlockedOpen((v) => !v)}
                aria-expanded={blockedOpen}
                data-testid="blocked-users-toggle"
              >
                <span className="settings-link-row__left">
                  <BlockIcon size={20} className="settings-link-row__icon" />
                  <span>{t('blockedUsersTitle')}</span>
                </span>
                <span className="settings-link-row__right">
                  <span className="tabular-nums">{blocks.length}</span>
                  <ChevronRightIcon
                    size={18}
                    className={`settings-chevron ${blockedOpen ? 'is-open' : ''}`}
                  />
                </span>
              </button>

              {blockedOpen && (
                <div className="blocked-drawer" data-testid="blocked-users-list">
                  {blocks.length === 0 ? (
                    <p className="muted">{t('blockedUsersEmpty')}</p>
                  ) : (
                    <ul className="stack stack--sm">
                      {blocks.map((b) => {
                        const name = b.blockedProfile?.displayName ?? b.blockedId;
                        return (
                          <li key={b.blockedId} className="blocked-item">
                            <div className="blocked-item__left">
                              <Avatar name={name} seed={b.blockedId} size="sm" />
                              <span className="blocked-item__name">{name}</span>
                            </div>
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              onClick={() => unblockUser(b.blockedId)}
                              data-testid={`unblock-${b.blockedId}`}
                            >
                              {t('unblockUser')}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <Link to="/privacy" className="settings-link-row settings-link-row--primary settings-row--divided">
              <span className="settings-link-row__left">
                <ShieldIcon size={20} />
                <span>{t('privacyLinkLabel')}</span>
              </span>
              <OpenInNewIcon size={18} />
            </Link>
          </article>
        </section>

        {/* Data & Account */}
        <section className="settings-section">
          <h2 className="settings-section-label settings-section-label--error">
            {t('dangerSection')}
          </h2>

          {deletedNotice && <p className="alert alert--success">{t('messagesDeleted')}</p>}

          <div className="stack stack--sm">
            <button
              type="button"
              className="btn btn--danger-outline btn--full"
              onClick={() => setConfirmKind('messages')}
              data-testid="delete-messages-btn"
            >
              <DeleteSweepIcon size={18} />
              <span>{t('deleteAllMessages')}</span>
            </button>

            <button
              type="button"
              className="btn btn--danger btn--full"
              onClick={() => setConfirmKind('account')}
              data-testid="delete-account-btn"
            >
              <PersonRemoveIcon size={18} />
              <span>{t('deleteAccount')}</span>
            </button>

            <button
              type="button"
              className="btn btn--ghost btn--full"
              onClick={() => signOut()}
              data-testid="logout-btn"
            >
              <LogoutIcon size={18} />
              <span>{t('logoutButton')}</span>
            </button>
          </div>
        </section>
      </div>

      <ConfirmModal
        open={confirmKind !== null}
        message={
          confirmKind === 'account' ? t('deleteAccountConfirm') : t('deleteAllMessagesConfirm')
        }
        confirmLabel={confirmKind === 'account' ? t('deleteAccount') : t('deleteAllMessages')}
        cancelLabel={t('cancel')}
        onConfirm={handleDangerConfirm}
        onCancel={() => setConfirmKind(null)}
      />
    </Layout>
  );
}
