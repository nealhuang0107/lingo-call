import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { Layout } from '../components/Layout';
import { buildInviteUrl, generateQrDataUrl } from '../utils/qr';

export function InvitePage() {
  const { profile } = useApp();
  const { t } = useI18n();
  const [qrUrl, setQrUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const inviteUrl = profile ? buildInviteUrl(profile.friendCode) : '';
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!inviteUrl) return;
    let mounted = true;
    generateQrDataUrl(inviteUrl)
      .then((url) => {
        if (mounted) setQrUrl(url);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [inviteUrl]);

  if (!profile) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for restricted clipboard contexts
      const input = document.createElement('input');
      input.value = inviteUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShare = async () => {
    if (!canShare) return;
    try {
      await navigator.share({
        title: t('appName'),
        text: t('shareText'),
        url: inviteUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <Layout>
      <div className="page">
        <header className="page-header">
          <h1>{t('inviteTitle')}</h1>
        </header>

        <section className="card invite-card">
          <p className="muted">{t('inviteDesc')}</p>

          <div className="invite-code-box">
            <span className="muted">{t('myFriendCode')}</span>
            <strong className="invite-code" data-testid="my-friend-code">
              {profile.friendCode}
            </strong>
          </div>

          {qrUrl && (
            <div className="qr-wrapper">
              <img
                src={qrUrl}
                alt={t('myInviteLink')}
                className="qr-image"
                data-testid="invite-qr"
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="invite-link-input" className="field__label">
              {t('myInviteLink')}
            </label>
            <input
              id="invite-link-input"
              type="text"
              readOnly
              className="input input--mono"
              value={inviteUrl}
              data-testid="invite-link-input"
              onFocus={(e) => e.currentTarget.select()}
            />
          </div>

          <div className="btn-row">
            <button
              type="button"
              className="btn btn--primary"
              onClick={handleCopy}
              data-testid="copy-invite-btn"
            >
              {copied ? t('copied') : t('copyLink')}
            </button>
            {canShare && (
              <button
                type="button"
                className="btn btn--outline"
                onClick={handleShare}
                data-testid="share-invite-btn"
              >
                {t('shareLink')}
              </button>
            )}
          </div>
        </section>
      </div>
    </Layout>
  );
}
