import { afterEach, describe, expect, it, vi } from 'vitest';
import { CallManager, type CallSnapshot } from '../src/webrtc/CallManager';
import { DemoBackend } from '../src/backend/demo/DemoBackend';
import type { SignalingEvent } from '../src/types/models';

function createFakeStream() {
  const stop = vi.fn();
  const track = { kind: 'video', enabled: true, stop } as unknown as MediaStreamTrack;
  const stream = {
    getTracks: () => [track],
    getAudioTracks: () => [],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;
  return { stream, stop };
}

describe('CallManager starting_media state', () => {
  const originalMediaDevices = navigator.mediaDevices;

  afterEach(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: originalMediaDevices,
      configurable: true,
    });
    vi.restoreAllMocks();
  });

  it('transitions to starting_media while getUserMedia is pending and can be cancelled cleanly', async () => {
    const backend = new DemoBackend({ slot: 'cm-cancel-test' });
    const sentSignals: SignalingEvent[] = [];
    vi.spyOn(backend.signaling, 'sendSignal').mockImplementation(async (ev) => {
      sentSignals.push(ev);
    });

    let resolveGum!: (stream: MediaStream) => void;
    const gumPromise = new Promise<MediaStream>((resolve) => {
      resolveGum = resolve;
    });

    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn(() => gumPromise),
      },
      configurable: true,
    });

    const snapshots: CallSnapshot[] = [];
    const cm = new CallManager({
      backend,
      myUserId: 'user-a',
      onChange: (snap) => snapshots.push({ ...snap }),
    });

    const startPromise = cm.startCall('user-b', 'user-a:user-b');
    expect(cm.getSnapshot().state).toBe('starting_media');
    expect(cm.getSnapshot().peerId).toBe('user-b');

    // User presses Cancel before getUserMedia resolves
    await cm.hangUp();
    expect(cm.getSnapshot().state).toBe('idle');
    expect(cm.getSnapshot().errorCode).toBeNull();

    // Now getUserMedia resolves late — its tracks must be stopped and no call-invite sent
    const { stream, stop } = createFakeStream();
    resolveGum(stream);
    await startPromise;

    expect(stop).toHaveBeenCalledTimes(1);
    expect(cm.getSnapshot().state).toBe('idle');
    expect(sentSignals.some((s) => s.type === 'call-invite')).toBe(false);

    cm.dispose();
  });

  it('returns to idle with media_permission error when getUserMedia fails', async () => {
    const backend = new DemoBackend({ slot: 'cm-error-test' });

    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn(async () => {
          throw new DOMException('Permission denied', 'NotAllowedError');
        }),
      },
      configurable: true,
    });

    const cm = new CallManager({
      backend,
      myUserId: 'user-a',
      onChange: () => {},
    });

    await cm.startCall('user-b', 'user-a:user-b');

    expect(cm.getSnapshot().state).toBe('idle');
    expect(cm.getSnapshot().errorCode).toBe('media_permission');

    cm.dispose();
  });
});
