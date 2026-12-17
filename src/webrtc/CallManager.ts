import type { Backend } from '../backend/interfaces';
import { getRtcConfiguration } from '../config/env';
import type { CallState, SignalingEvent } from '../types/models';

export const RING_TIMEOUT_MS = 30_000;
const RECONNECT_TIMEOUT_MS = 10_000;

export type CallErrorCode = 'media_permission' | 'turn_needed' | 'blocked_or_not_friend' | null;

export interface CallSnapshot {
  state: CallState;
  callId: string | null;
  peerId: string | null;
  roomId: string | null;
  isInitiator: boolean;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  muted: boolean;
  cameraOff: boolean;
  facingMode: 'user' | 'environment';
  errorCode: CallErrorCode;
}

export interface CallManagerOptions {
  backend: Backend;
  myUserId: string;
  onChange: (snapshot: CallSnapshot) => void;
  onMissedCall?: (roomId: string) => void;
  onCallDeclined?: (roomId: string) => void;
  canAcceptCallFrom?: (peerId: string) => boolean;
}

function createCallId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `call-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export class CallManager {
  private pc: RTCPeerConnection | null = null;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private ringTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private hasRetriedReconnect = false;
  private disposed = false;
  private mediaRequestSeq = 0;

  private snapshot: CallSnapshot = {
    state: 'idle',
    callId: null,
    peerId: null,
    roomId: null,
    isInitiator: false,
    localStream: null,
    remoteStream: null,
    muted: false,
    cameraOff: false,
    facingMode: 'user',
    errorCode: null,
  };

  constructor(private readonly options: CallManagerOptions) {}

  getSnapshot(): CallSnapshot {
    return this.snapshot;
  }

  private update(patch: Partial<CallSnapshot>): void {
    if (this.disposed) return;
    this.snapshot = { ...this.snapshot, ...patch };
    this.options.onChange(this.snapshot);
  }

  private clearTimers(): void {
    if (this.ringTimer) {
      clearTimeout(this.ringTimer);
      this.ringTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private stopStream(stream: MediaStream | null): void {
    if (!stream) return;
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }

  private resetToIdle(errorCode: CallErrorCode = null): void {
    this.clearTimers();
    this.pendingCandidates = [];
    this.hasRetriedReconnect = false;

    if (this.pc) {
      this.pc.onicecandidate = null;
      this.pc.ontrack = null;
      this.pc.oniceconnectionstatechange = null;
      this.pc.onconnectionstatechange = null;
      this.pc.close();
      this.pc = null;
    }

    this.stopStream(this.snapshot.localStream);

    this.update({
      state: 'idle',
      callId: null,
      peerId: null,
      roomId: null,
      isInitiator: false,
      localStream: null,
      remoteStream: null,
      muted: false,
      cameraOff: false,
      facingMode: 'user',
      errorCode,
    });
  }

  clearError(): void {
    if (this.snapshot.errorCode) {
      this.update({ errorCode: null });
    }
  }

  private async acquireMedia(
    facingMode: 'user' | 'environment' = 'user',
    reqSeq?: number,
  ): Promise<MediaStream | null> {
    const isCancelled = () =>
      this.disposed || (reqSeq !== undefined && this.mediaRequestSeq !== reqSeq);

    const finalizeStream = (stream: MediaStream): MediaStream | null => {
      if (isCancelled()) {
        this.stopStream(stream);
        return null;
      }
      return stream;
    };

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      if (!isCancelled()) {
        this.update({ errorCode: 'media_permission' });
      }
      return null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode },
        audio: true,
      });
      return finalizeStream(stream);
    } catch {
      if (isCancelled()) return null;
      try {
        // Fallback without facingMode constraint (e.g. desktop webcams / fake devices)
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        return finalizeStream(stream);
      } catch {
        if (isCancelled()) return null;
        // Brief retry in case camera device is still releasing from a just-ended call
        await new Promise((r) => setTimeout(r, 250));
        if (isCancelled()) return null;
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
          return finalizeStream(stream);
        } catch {
          if (!isCancelled()) {
            this.update({ errorCode: 'media_permission' });
          }
          return null;
        }
      }
    }
  }

  async startCall(peerId: string, roomId: string): Promise<void> {
    if (this.snapshot.state !== 'idle') return;
    this.clearError();

    const reqSeq = ++this.mediaRequestSeq;
    this.hasRetriedReconnect = false;
    this.update({
      state: 'starting_media',
      callId: null,
      peerId,
      roomId,
      isInitiator: true,
      localStream: null,
      remoteStream: null,
      muted: false,
      cameraOff: false,
      facingMode: 'user',
      errorCode: null,
    });

    const localStream = await this.acquireMedia('user', reqSeq);
    if (!localStream) {
      if (this.mediaRequestSeq === reqSeq && this.getSnapshot().state === 'starting_media') {
        this.resetToIdle('media_permission');
      }
      return;
    }

    if (this.mediaRequestSeq !== reqSeq || this.getSnapshot().state !== 'starting_media') {
      this.stopStream(localStream);
      return;
    }

    const callId = createCallId();
    this.update({
      state: 'calling',
      callId,
      peerId,
      roomId,
      isInitiator: true,
      localStream,
      remoteStream: null,
      muted: false,
      cameraOff: false,
      facingMode: 'user',
      errorCode: null,
    });

    try {
      await this.options.backend.signaling.sendSignal({
        type: 'call-invite',
        roomId,
        fromId: this.options.myUserId,
        toId: peerId,
        callId,
      });
    } catch {
      this.resetToIdle('blocked_or_not_friend');
      return;
    }

    this.ringTimer = setTimeout(() => {
      if (this.snapshot.state === 'calling' && this.snapshot.callId === callId) {
        const missedRoomId = roomId;
        this.options.backend.signaling
          .sendSignal({
            type: 'call-end',
            roomId,
            fromId: this.options.myUserId,
            toId: peerId,
            callId,
            reason: 'timeout',
          })
          .catch(() => {});
        this.resetToIdle(null);
        this.options.onMissedCall?.(missedRoomId);
      }
    }, RING_TIMEOUT_MS);
  }

  async acceptIncomingCall(): Promise<void> {
    if (this.snapshot.state !== 'ringing') return;
    const { callId, peerId, roomId } = this.snapshot;
    if (!callId || !peerId || !roomId) return;

    this.clearTimers();
    const reqSeq = ++this.mediaRequestSeq;
    const localStream = await this.acquireMedia('user', reqSeq);
    if (!localStream) {
      await this.declineIncomingCall();
      if (!this.disposed) {
        this.update({ errorCode: 'media_permission' });
      }
      return;
    }

    this.update({
      state: 'connecting',
      localStream,
      muted: false,
      cameraOff: false,
      errorCode: null,
    });

    this.createPeerConnection(callId, peerId, roomId, localStream);

    try {
      await this.options.backend.signaling.sendSignal({
        type: 'call-accept',
        roomId,
        fromId: this.options.myUserId,
        toId: peerId,
        callId,
      });
    } catch {
      this.resetToIdle('blocked_or_not_friend');
    }
  }

  async declineIncomingCall(): Promise<void> {
    if (this.snapshot.state !== 'ringing') return;
    const { callId, peerId, roomId } = this.snapshot;
    if (callId && peerId && roomId) {
      await this.options.backend.signaling
        .sendSignal({
          type: 'call-decline',
          roomId,
          fromId: this.options.myUserId,
          toId: peerId,
          callId,
        })
        .catch(() => {});
    }
    this.resetToIdle(null);
  }

  async hangUp(): Promise<void> {
    const { callId, peerId, roomId, state } = this.snapshot;
    if (state === 'idle') return;

    this.mediaRequestSeq++;

    if (callId && peerId && roomId) {
      await this.options.backend.signaling
        .sendSignal({
          type: 'call-end',
          roomId,
          fromId: this.options.myUserId,
          toId: peerId,
          callId,
          reason: 'hangup',
        })
        .catch(() => {});
    }
    this.resetToIdle(null);
  }

  toggleMute(): void {
    const stream = this.snapshot.localStream;
    if (!stream) return;
    const nextMuted = !this.snapshot.muted;
    for (const track of stream.getAudioTracks()) {
      track.enabled = !nextMuted;
    }
    this.update({ muted: nextMuted });
  }

  toggleCamera(): void {
    const stream = this.snapshot.localStream;
    if (!stream) return;
    const nextOff = !this.snapshot.cameraOff;
    for (const track of stream.getVideoTracks()) {
      track.enabled = !nextOff;
    }
    this.update({ cameraOff: nextOff });
  }

  async switchCamera(): Promise<void> {
    const stream = this.snapshot.localStream;
    if (!stream || !navigator.mediaDevices?.getUserMedia) return;

    const nextFacing: 'user' | 'environment' =
      this.snapshot.facingMode === 'user' ? 'environment' : 'user';

    try {
      const nextVideoStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
        audio: false,
      });
      const newTrack = nextVideoStream.getVideoTracks()[0];
      if (!newTrack) return;

      newTrack.enabled = !this.snapshot.cameraOff;

      const oldTracks = stream.getVideoTracks();
      for (const old of oldTracks) {
        stream.removeTrack(old);
        old.stop();
      }
      stream.addTrack(newTrack);

      if (this.pc) {
        const videoSender = this.pc.getSenders().find((s) => s.track?.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(newTrack);
        }
      }

      // Emit a fresh MediaStream wrapper so React re-renders local preview
      const updatedStream = new MediaStream(stream.getTracks());
      this.update({ localStream: updatedStream, facingMode: nextFacing });
    } catch {
      // Single-camera devices may not support switching facingMode; keep current camera
    }
  }

  async handleSignal(event: SignalingEvent): Promise<void> {
    if (this.disposed) return;

    switch (event.type) {
      case 'call-invite': {
        if (this.options.canAcceptCallFrom && !this.options.canAcceptCallFrom(event.fromId)) {
          return;
        }
        if (this.snapshot.state !== 'idle') {
          await this.options.backend.signaling
            .sendSignal({
              type: 'call-decline',
              roomId: event.roomId,
              fromId: this.options.myUserId,
              toId: event.fromId,
              callId: event.callId,
            })
            .catch(() => {});
          return;
        }

        this.hasRetriedReconnect = false;
        this.update({
          state: 'ringing',
          callId: event.callId,
          peerId: event.fromId,
          roomId: event.roomId,
          isInitiator: false,
          errorCode: null,
        });

        this.ringTimer = setTimeout(() => {
          if (this.snapshot.state === 'ringing' && this.snapshot.callId === event.callId) {
            this.resetToIdle(null);
          }
        }, RING_TIMEOUT_MS + 2000);
        break;
      }

      case 'call-accept': {
        if (this.snapshot.callId !== event.callId || this.snapshot.state !== 'calling') return;
        this.clearTimers();
        this.update({ state: 'connecting' });
        if (!this.snapshot.localStream) return;

        const pc = this.createPeerConnection(
          event.callId,
          event.fromId,
          event.roomId,
          this.snapshot.localStream,
        );
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await this.options.backend.signaling.sendSignal({
          type: 'webrtc-offer',
          roomId: event.roomId,
          fromId: this.options.myUserId,
          toId: event.fromId,
          callId: event.callId,
          sdp: offer,
        });
        break;
      }

      case 'call-decline': {
        if (this.snapshot.callId !== event.callId) return;
        const roomId = this.snapshot.roomId;
        const wasInitiator = this.snapshot.isInitiator;
        this.resetToIdle(null);
        if (wasInitiator && roomId) {
          this.options.onCallDeclined?.(roomId);
        }
        break;
      }

      case 'call-end': {
        if (this.snapshot.callId !== event.callId) return;
        this.resetToIdle(null);
        break;
      }

      case 'webrtc-offer': {
        if (this.snapshot.callId !== event.callId) return;
        const localStream = this.snapshot.localStream;
        if (!localStream) return;

        const pc =
          this.pc ??
          this.createPeerConnection(event.callId, event.fromId, event.roomId, localStream);

        await pc.setRemoteDescription(new RTCSessionDescription(event.sdp));
        await this.drainPendingCandidates(pc);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await this.options.backend.signaling.sendSignal({
          type: 'webrtc-answer',
          roomId: event.roomId,
          fromId: this.options.myUserId,
          toId: event.fromId,
          callId: event.callId,
          sdp: answer,
        });
        break;
      }

      case 'webrtc-answer': {
        if (this.snapshot.callId !== event.callId || !this.pc) return;
        await this.pc.setRemoteDescription(new RTCSessionDescription(event.sdp));
        await this.drainPendingCandidates(this.pc);
        break;
      }

      case 'webrtc-ice': {
        if (this.snapshot.callId !== event.callId) return;
        if (this.pc && this.pc.remoteDescription) {
          await this.pc.addIceCandidate(new RTCIceCandidate(event.candidate)).catch(() => {});
        } else {
          this.pendingCandidates.push(event.candidate);
        }
        break;
      }

      case 'webrtc-ice-restart-request': {
        if (
          this.snapshot.callId !== event.callId ||
          !this.snapshot.isInitiator ||
          !this.pc
        ) {
          return;
        }
        await this.triggerIceRestartOffer();
        break;
      }

      default:
        break;
    }
  }

  private createPeerConnection(
    callId: string,
    peerId: string,
    roomId: string,
    localStream: MediaStream,
  ): RTCPeerConnection {
    if (this.pc) {
      return this.pc;
    }

    const pc = new RTCPeerConnection(getRtcConfiguration());
    this.pc = pc;

    for (const track of localStream.getTracks()) {
      pc.addTrack(track, localStream);
    }

    const remoteMedia = new MediaStream();

    pc.ontrack = (ev: RTCTrackEvent) => {
      if (ev.streams && ev.streams[0]) {
        this.update({ remoteStream: ev.streams[0] });
      } else {
        remoteMedia.addTrack(ev.track);
        this.update({ remoteStream: new MediaStream(remoteMedia.getTracks()) });
      }
    };

    pc.onicecandidate = (ev: RTCPeerConnectionIceEvent) => {
      if (!ev.candidate) return;
      this.options.backend.signaling
        .sendSignal({
          type: 'webrtc-ice',
          roomId,
          fromId: this.options.myUserId,
          toId: peerId,
          callId,
          candidate: ev.candidate.toJSON(),
        })
        .catch(() => {});
    };

    const handleConnectionState = () => {
      const iceState = pc.iceConnectionState;
      const connState = pc.connectionState;

      if (iceState === 'connected' || iceState === 'completed' || connState === 'connected') {
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        this.hasRetriedReconnect = false;
        if (this.snapshot.state !== 'connected') {
          this.update({ state: 'connected', errorCode: null });
        }
        return;
      }

      if (iceState === 'disconnected' || iceState === 'failed' || connState === 'failed') {
        if (!this.hasRetriedReconnect) {
          this.hasRetriedReconnect = true;
          this.update({ state: 'reconnecting' });
          this.attemptSingleReconnect();
        } else if (iceState === 'failed' || connState === 'failed') {
          this.markConnectionFailed();
        }
      }
    };

    pc.oniceconnectionstatechange = handleConnectionState;
    pc.onconnectionstatechange = handleConnectionState;

    return pc;
  }

  private attemptSingleReconnect(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      if (this.snapshot.state === 'reconnecting') {
        this.markConnectionFailed();
      }
    }, RECONNECT_TIMEOUT_MS);

    if (this.snapshot.isInitiator) {
      this.triggerIceRestartOffer().catch(() => this.markConnectionFailed());
    } else if (this.snapshot.callId && this.snapshot.peerId && this.snapshot.roomId) {
      this.options.backend.signaling
        .sendSignal({
          type: 'webrtc-ice-restart-request',
          roomId: this.snapshot.roomId,
          fromId: this.options.myUserId,
          toId: this.snapshot.peerId,
          callId: this.snapshot.callId,
        })
        .catch(() => this.markConnectionFailed());
    }
  }

  private async triggerIceRestartOffer(): Promise<void> {
    if (!this.pc || !this.snapshot.callId || !this.snapshot.peerId || !this.snapshot.roomId) {
      return;
    }
    const offer = await this.pc.createOffer({ iceRestart: true });
    await this.pc.setLocalDescription(offer);
    await this.options.backend.signaling.sendSignal({
      type: 'webrtc-offer',
      roomId: this.snapshot.roomId,
      fromId: this.options.myUserId,
      toId: this.snapshot.peerId,
      callId: this.snapshot.callId,
      sdp: offer,
      iceRestart: true,
    });
  }

  private markConnectionFailed(): void {
    this.clearTimers();
    this.update({
      state: 'failed',
      errorCode: 'turn_needed',
    });
  }

  private async drainPendingCandidates(pc: RTCPeerConnection): Promise<void> {
    const queued = this.pendingCandidates;
    this.pendingCandidates = [];
    for (const candidate of queued) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
    }
  }

  dispose(): void {
    this.mediaRequestSeq++;
    this.resetToIdle(null);
    this.disposed = true;
  }
}
