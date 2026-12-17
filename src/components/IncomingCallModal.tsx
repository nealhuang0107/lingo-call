import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { getLanguageMeta } from '../utils/language';
import { Avatar } from './Avatar';
import { CallEndIcon, VideocamIcon, VolumeIcon } from './Icons';

export function IncomingCallModal() {
  const {
    call,
    profile,
    friends,
    acceptIncomingCall,
    declineIncomingCall,
    ringtoneEnabled,
    setRingtoneEnabled,
  } = useApp();
  const { t } = useI18n();
  const navigate = useNavigate();

  if (call.state !== 'ringing' || !call.peerId) return null;

  const callerProfile = friends.find(
    (f) => f.userA === call.peerId || f.userB === call.peerId,
  )?.friendProfile;
  const callerName = callerProfile?.displayName ?? 'Friend';
  const peerMeta = getLanguageMeta(callerProfile?.lang ?? 'en');
  const myMeta = getLanguageMeta(profile?.lang ?? 'zh-TW');

  const handleAccept = async () => {
    const peerId = call.peerId;
    await acceptIncomingCall();
    if (peerId) {
      navigate(`/chat/${peerId}`);
    }
  };

  return (
    <div
      className="incoming-screen"
      role="dialog"
      aria-modal="true"
      aria-label={t('incomingCallTitle')}
      data-testid="incoming-call-modal"
    >
      <div className="incoming-screen__inner">
        <header className="incoming-screen__top">
          <div className="incoming-screen__badge">
            <VideocamIcon size={16} />
            <span>{t('incomingCallBadge')}</span>
          </div>

          <button
            type="button"
            className="incoming-screen__ringtone"
            onClick={() => setRingtoneEnabled(!ringtoneEnabled)}
            data-testid="toggle-ringtone-btn"
          >
            <VolumeIcon size={14} muted={!ringtoneEnabled} />
            <span>{ringtoneEnabled ? t('ringtoneOn') : t('ringtoneOff')}</span>
          </button>
        </header>

        <main className="incoming-screen__center">
          <div className="incoming-screen__aura">
            <div className="incoming-screen__avatar-ring">
              <Avatar name={callerName} seed={call.peerId} size="xl" />
            </div>
          </div>

          <div className="incoming-screen__text">
            <h1 className="incoming-screen__title">
              {t('incomingCallFrom', { name: callerName })}
            </h1>
            <p className="incoming-screen__subtitle">
              {t('incomingCallLiveChatReady', {
                peerLang: `${peerMeta.region} ${peerMeta.nativeName}`,
                myLang: `${myMeta.region} ${myMeta.nativeName}`,
              })}
            </p>
          </div>
        </main>

        <footer className="incoming-screen__footer">
          <div className="incoming-screen__actions">
            <div className="incoming-screen__action-col">
              <button
                type="button"
                className="incoming-screen__btn incoming-screen__btn--decline"
                onClick={() => declineIncomingCall()}
                aria-label={t('declineCall')}
                data-testid="decline-call-btn"
              >
                <CallEndIcon size={28} />
              </button>
              <span className="incoming-screen__action-label">{t('declineCall')}</span>
            </div>

            <div className="incoming-screen__action-col">
              <button
                type="button"
                className="incoming-screen__btn incoming-screen__btn--accept"
                onClick={handleAccept}
                aria-label={t('acceptCall')}
                data-testid="accept-call-btn"
              >
                <VideocamIcon size={28} filled />
              </button>
              <span className="incoming-screen__action-label">{t('acceptCall')}</span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
