import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { CopyIcon, ShareIcon, ShieldCheckIcon } from '../components/Icons';
import { Layout } from '../components/Layout';
import { ShellHeader } from '../components/ShellHeader';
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

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
    } catch {
      const input = document.createElement('input');
      input.value = inviteUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    if (canShare) {
      try {
        await navigator.share({
          title: t('appName'),
          text: t('shareText'),
          url: inviteUrl,
        });
        return;
      } catch {
        // User dismissed share sheet
        return;
      }
    }
    await copyToClipboard();
  };

  return (
    <Layout
      header={<ShellHeader title={t('inviteTitle')} subtitle={t('inviteSubtitle')} />}
    >
      <div className="page">
        <article className="card card--elevated invite-card">
          <div className="qr-frame">
            {qrUrl ? (
              <img
                src={qrUrl}
                alt={t('myInviteLink')}
                className="qr-image"
                data-testid="invite-qr"
              />
            ) : (
              <div className="qr-placeholder" aria-hidden="true" />
            )}
          </div>

          <div className="invite-code-block">
            <span className="invite-code-block__label">{t('myFriendCode')}</span>
            <div className="invite-code-box">
              <strong className="invite-code tabular-nums" data-testid="my-friend-code">
                {profile.friendCode}
              </strong>
            </div>
          </div>

          <div className="invite-link-block">
            <input
              id="invite-link-input"
              type="text"
              readOnly
              aria-label={t('myInviteLink')}
              className="invite-link-input"
              value={inviteUrl}
              data-testid="invite-link-input"
              onFocus={(e) => e.currentTarget.select()}
            />

            <div className="invite-actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={copyToClipboard}
                data-testid="copy-invite-btn"
              >
                <CopyIcon size={18} />
                <span>{copied ? t('copied') : t('copyShort')}</span>
              </button>

              <button
                type="button"
                className="btn btn--secondary"
                onClick={handleShare}
                data-testid="share-invite-btn"
              >
                <ShareIcon size={18} />
                <span>{t('shareShort')}</span>
              </button>
            </div>

            {copied && (
              <p className="invite-copied-toast" role="status">
                {t('inviteCopiedToast')}
              </p>
            )}
          </div>
        </article>

        <div className="privacy-callout">
          <span className="privacy-callout__icon">
            <ShieldCheckIcon size={20} />
          </span>
          <p className="privacy-callout__text">{t('invitePrivacyNote')}</p>
        </div>
      </div>
    </Layout>
  );
}
