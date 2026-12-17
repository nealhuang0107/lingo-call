import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { Avatar } from './Avatar';

export function IncomingCallModal() {
  const {
    call,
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

  const handleAccept = async () => {
    const peerId = call.peerId;
    await acceptIncomingCall();
    if (peerId) {
      navigate(`/chat/${peerId}`);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="incoming-call-modal">
      <div className="modal-card incoming-call">
        <Avatar name={callerName} seed={call.peerId} size="lg" online />
        <h2 className="incoming-call__title">{t('incomingCallTitle')}</h2>
        <p className="incoming-call__subtitle">
          {t('incomingCallFrom', { name: callerName })}
        </p>

        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() => setRingtoneEnabled(!ringtoneEnabled)}
          data-testid="toggle-ringtone-btn"
        >
          {ringtoneEnabled ? t('ringtoneOn') : t('ringtoneOff')}
        </button>

        <div className="incoming-call__actions">
          <button
            type="button"
            className="btn btn--danger"
            onClick={() => declineIncomingCall()}
            data-testid="decline-call-btn"
          >
            {t('declineCall')}
          </button>
          <button
            type="button"
            className="btn btn--success"
            onClick={handleAccept}
            data-testid="accept-call-btn"
          >
            {t('acceptCall')}
          </button>
        </div>
      </div>
    </div>
  );
}
