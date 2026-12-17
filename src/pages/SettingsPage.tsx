import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { Avatar } from '../components/Avatar';
import { ConfirmModal } from '../components/ConfirmModal';
import { LanguageSelect } from '../components/LanguageSelect';
import { Layout } from '../components/Layout';
import { RETENTION_OPTIONS, type Language, type RetentionDays } from '../types/models';

export function SettingsPage() {
  const {
    profile,
    blocks,
    retentionDays,
    ringtoneEnabled,
    updateProfile,
    setRetentionDays,
    setRingtoneEnabled,
    unblockUser,
    deleteAllMyMessages,
    deleteAccount,
    signOut,
  } = useApp();
  const { t } = useI18n();

  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [lang, setLang] = useState<Language>(profile?.lang ?? 'zh-TW');
  const [savedNotice, setSavedNotice] = useState(false);
  const [deletedNotice, setDeletedNotice] = useState(false);
  const [confirmKind, setConfirmKind] = useState<'messages' | 'account' | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setLang(profile.lang);
    }
  }, [profile]);

  if (!profile) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    await updateProfile({ displayName: displayName.trim(), lang });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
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

  return (
    <Layout>
      <div className="page">
        <header className="page-header">
          <h1>{t('settingsTitle')}</h1>
        </header>

        <section className="card section">
          <h2 className="section__title">{t('profileSection')}</h2>
          <div className="profile-preview">
            <Avatar name={displayName || profile.displayName} seed={profile.id} size="lg" />
            <div>
              <div className="list-item__title">{profile.displayName}</div>
              <div className="muted">
                {t('myFriendCode')}: <strong>{profile.friendCode}</strong>
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="stack">
            <div className="field">
              <label htmlFor="settings-name" className="field__label">
                {t('displayNameLabel')}
              </label>
              <input
                id="settings-name"
                type="text"
                className="input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={32}
                data-testid="settings-name-input"
              />
            </div>

            <div className="field">
              <label htmlFor="settings-lang" className="field__label">
                {t('languageLabel')}
              </label>
              <LanguageSelect
                id="settings-lang"
                value={lang}
                onChange={setLang}
                testId="settings-lang-select"
              />
            </div>

            <div className="btn-row">
              <button type="submit" className="btn btn--primary" data-testid="save-profile-btn">
                {t('saveProfile')}
              </button>
              {savedNotice && <span className="status-online">{t('saved')}</span>}
            </div>
          </form>
        </section>

        <section className="card section">
          <h2 className="section__title">{t('retentionSection')}</h2>
          <p className="muted">{t('retentionDesc')}</p>
          <div className="segmented" role="radiogroup" aria-label={t('retentionSection')}>
            {RETENTION_OPTIONS.map((days: RetentionDays) => (
              <button
                key={days}
                type="button"
                className={`segmented__btn ${retentionDays === days ? 'is-active' : ''}`}
                onClick={() => setRetentionDays(days)}
                data-testid={`retention-${days}`}
              >
                {t('retentionDaysOption', { days })}
              </button>
            ))}
          </div>
        </section>

        <section className="card section">
          <h2 className="section__title">{t('callSection')}</h2>
          <label className="toggle-row">
            <span>{t('ringtoneToggleLabel')}</span>
            <input
              type="checkbox"
              checked={ringtoneEnabled}
              onChange={(e) => setRingtoneEnabled(e.target.checked)}
              data-testid="ringtone-checkbox"
            />
          </label>
        </section>

        <section className="card section">
          <h2 className="section__title">{t('blockedUsersTitle')}</h2>
          {blocks.length === 0 ? (
            <p className="muted">{t('blockedUsersEmpty')}</p>
          ) : (
            <ul className="list">
              {blocks.map((b) => {
                const name = b.blockedProfile?.displayName ?? b.blockedId;
                return (
                  <li key={b.blockedId} className="list-item">
                    <div className="list-item__left">
                      <Avatar name={name} seed={b.blockedId} size="sm" />
                      <span>{name}</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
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
        </section>

        <section className="card section">
          <h2 className="section__title">{t('dangerSection')}</h2>
          {deletedNotice && <p className="alert alert--success">{t('messagesDeleted')}</p>}
          <div className="stack">
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => setConfirmKind('messages')}
              data-testid="delete-messages-btn"
            >
              {t('deleteAllMessages')}
            </button>
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => setConfirmKind('account')}
              data-testid="delete-account-btn"
            >
              {t('deleteAccount')}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => signOut()}
              data-testid="logout-btn"
            >
              {t('logoutButton')}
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
        cancelLabel={t('decline')}
        onConfirm={handleDangerConfirm}
        onCancel={() => setConfirmKind(null)}
      />
    </Layout>
  );
}
