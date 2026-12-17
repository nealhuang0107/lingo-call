import { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';

interface VideoStageProps {
  peerName: string;
}

export function VideoStage({ peerName }: VideoStageProps) {
  const { call, hangUp, toggleMute, toggleCamera, switchCamera } = useApp();
  const { t } = useI18n();
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = remoteVideoRef.current;
    if (!el) return;
    if (el.srcObject !== call.remoteStream) {
      el.srcObject = call.remoteStream;
    }
    if (call.remoteStream) {
      el.play().catch(() => {});
    }
  }, [call.remoteStream]);

  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    if (el.srcObject !== call.localStream) {
      el.srcObject = call.localStream;
    }
    if (call.localStream) {
      el.play().catch(() => {});
    }
  }, [call.localStream]);

  const statusText = (() => {
    switch (call.state) {
      case 'calling':
        return t('calling');
      case 'connecting':
        return t('connecting');
      case 'reconnecting':
        return t('reconnecting');
      case 'failed':
        return t('callFailedTurn');
      case 'connected':
        return peerName;
      default:
        return '';
    }
  })();

  return (
    <section className="video-stage" data-testid="video-stage">
      <video
        ref={remoteVideoRef}
        className="video-stage__remote"
        autoPlay
        playsInline
        data-testid="remote-video"
      />

      {!call.remoteStream && (
        <div className="video-stage__placeholder">
          <span>{statusText}</span>
        </div>
      )}

      <div className="video-stage__status-pill" data-testid="call-status">
        {statusText}
      </div>

      {call.errorCode === 'turn_needed' && (
        <div className="video-stage__error" data-testid="call-error-turn">
          {t('callFailedTurn')}
        </div>
      )}

      <video
        ref={localVideoRef}
        className={`video-stage__local ${call.cameraOff ? 'video-stage__local--hidden' : ''}`}
        autoPlay
        playsInline
        muted
        data-testid="local-video"
      />

      <div className="video-stage__controls">
        <button
          type="button"
          className={`call-ctrl ${call.muted ? 'call-ctrl--active' : ''}`}
          onClick={toggleMute}
          data-testid="mute-btn"
          aria-label={call.muted ? t('unmuteMic') : t('muteMic')}
        >
          {call.muted ? t('unmuteMic') : t('muteMic')}
        </button>

        <button
          type="button"
          className={`call-ctrl ${call.cameraOff ? 'call-ctrl--active' : ''}`}
          onClick={toggleCamera}
          data-testid="camera-btn"
          aria-label={call.cameraOff ? t('cameraOn') : t('cameraOff')}
        >
          {call.cameraOff ? t('cameraOn') : t('cameraOff')}
        </button>

        <button
          type="button"
          className="call-ctrl"
          onClick={() => switchCamera()}
          data-testid="switch-camera-btn"
          aria-label={t('switchCamera')}
        >
          {t('switchCamera')}
        </button>

        <button
          type="button"
          className="call-ctrl call-ctrl--hangup"
          onClick={() => hangUp()}
          data-testid="hangup-btn"
          aria-label={t('hangUp')}
        >
          {t('hangUp')}
        </button>
      </div>
    </section>
  );
}
