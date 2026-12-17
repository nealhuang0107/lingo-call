import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { formatCallDuration } from '../utils/language';
import {
  CallEndIcon,
  FlipCameraIcon,
  MicIcon,
  MicOffIcon,
  VideocamIcon,
  VideocamOffIcon,
} from './Icons';

interface VideoStageProps {
  peerName: string;
}

export function VideoStage({ peerName }: VideoStageProps) {
  const { call, hangUp, toggleMute, toggleCamera, switchCamera } = useApp();
  const { t } = useI18n();
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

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

  useEffect(() => {
    if (call.state !== 'connected') {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    setElapsedSec(0);
    const interval = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [call.state, call.callId]);

  const statusLabel = (() => {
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
        return '';
      default:
        return '';
    }
  })();

  const isConnected = call.state === 'connected';

  return (
    <section className="video-stage" aria-label={t('connected')} data-testid="video-stage">
      <video
        ref={remoteVideoRef}
        className="video-stage__remote"
        autoPlay
        playsInline
        data-testid="remote-video"
      />

      {!call.remoteStream && (
        <div className="video-stage__placeholder">
          <span>{statusLabel || peerName}</span>
        </div>
      )}

      <div className="video-stage__scrim-top" aria-hidden="true" />
      <div className="video-stage__scrim-bottom" aria-hidden="true" />

      <div className="video-stage__status-pill" data-testid="call-status">
        <span
          className={`video-stage__dot ${isConnected ? 'video-stage__dot--live' : 'video-stage__dot--pending'}`}
          aria-hidden="true"
        />
        <span className="video-stage__peer-name">{peerName}</span>
        {isConnected ? (
          <span className="video-stage__timer tabular-nums">{formatCallDuration(elapsedSec)}</span>
        ) : (
          statusLabel && <span className="video-stage__state-text">{statusLabel}</span>
        )}
      </div>

      {call.errorCode === 'turn_needed' && (
        <div className="video-stage__error" data-testid="call-error-turn">
          {t('callFailedTurn')}
        </div>
      )}

      <div className="video-stage__local-wrap">
        <video
          ref={localVideoRef}
          className={`video-stage__local ${call.cameraOff ? 'video-stage__local--hidden' : ''} ${
            call.facingMode === 'user' ? 'video-stage__local--mirror' : ''
          }`}
          autoPlay
          playsInline
          muted
          data-testid="local-video"
        />
        {call.cameraOff && (
          <div className="video-stage__local-off" aria-hidden="true">
            <VideocamOffIcon size={20} />
          </div>
        )}
      </div>

      <div className="video-stage__controls">
        <button
          type="button"
          className={`call-ctrl ${call.muted ? 'call-ctrl--active' : ''}`}
          onClick={toggleMute}
          data-testid="mute-btn"
          aria-label={call.muted ? t('unmuteMic') : t('muteMic')}
          title={call.muted ? t('unmuteMic') : t('muteMic')}
        >
          {call.muted ? <MicOffIcon size={22} /> : <MicIcon size={22} />}
        </button>

        <button
          type="button"
          className={`call-ctrl ${call.cameraOff ? 'call-ctrl--active' : ''}`}
          onClick={toggleCamera}
          data-testid="camera-btn"
          aria-label={call.cameraOff ? t('cameraOn') : t('cameraOff')}
          title={call.cameraOff ? t('cameraOn') : t('cameraOff')}
        >
          {call.cameraOff ? <VideocamOffIcon size={22} /> : <VideocamIcon size={22} />}
        </button>

        <button
          type="button"
          className="call-ctrl"
          onClick={() => switchCamera()}
          data-testid="switch-camera-btn"
          aria-label={t('switchCamera')}
          title={t('switchCamera')}
        >
          <FlipCameraIcon size={22} />
        </button>

        <button
          type="button"
          className="call-ctrl call-ctrl--hangup"
          onClick={() => hangUp()}
          data-testid="hangup-btn"
          aria-label={t('hangUp')}
          title={t('hangUp')}
        >
          <CallEndIcon size={24} />
        </button>
      </div>
    </section>
  );
}
