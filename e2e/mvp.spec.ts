import { expect, test } from '@playwright/test';
import { createDemoPair } from './helpers/demoBridge';

test.describe('lingo-call MVP E2E (Demo mode, two isolated BrowserContexts)', () => {
  test('full flow: invite & accept -> zh-TW to vi translation + original -> WebRTC video call -> block', async ({
    browser,
  }) => {
    const pair = await createDemoPair(browser);
    const { pageA, pageB, gotoA, gotoB } = pair;

    try {
      // 1. User A logs in as Alice (zh-TW)
      await gotoA('./');
      await expect(pageA.getByTestId('demo-banner')).toBeVisible();
      await pageA.getByTestId('login-lang-zh-TW').click();
      await pageA.getByTestId('demo-nickname-input').fill('Alice');
      await pageA.getByTestId('demo-login-btn').click();
      await expect(pageA.getByTestId('friends-list-section')).toBeVisible();

      // 2. A gets invite link
      await pageA.getByTestId('nav-invite').click();
      const inviteLink = await pageA.getByTestId('invite-link-input').inputValue();
      expect(inviteLink).toContain('#/add/');
      await expect(pageA.getByTestId('invite-qr')).toBeVisible();

      // 3. User B opens A's invite link -> prompted to log in first -> logs in as Bob (vi) -> sends request
      await gotoB(inviteLink);
      await expect(pageB.getByTestId('demo-nickname-input')).toBeVisible();
      await pageB.getByTestId('login-lang-vi').click();
      await pageB.getByTestId('demo-nickname-input').fill('Bob');
      await pageB.getByTestId('demo-login-btn').click();

      // Redirected back to /add/:code automatically
      await expect(pageB.getByTestId('add-friend-prompt')).toContainText('Alice');
      await pageB.getByTestId('send-friend-request-btn').click();
      await expect(pageB.getByTestId('request-sent-notice')).toBeVisible();

      // 4. A sees incoming request and accepts -> both see each other in friend list
      await pageA.getByTestId('nav-friends').click();
      await expect(pageA.getByTestId('incoming-requests-section')).toContainText('Bob');
      await pageA.getByTestId('accept-request-btn').click();

      await expect(pageA.getByTestId('friends-list-section')).toContainText('Bob');
      await pageB.getByTestId('nav-friends').click();
      await expect(pageB.getByTestId('friends-list-section')).toContainText('Alice');

      // 5. Open chat on both sides -> A sends Chinese message -> B (vi) sees Vietnamese translation + expandable original
      await pageA.getByTestId('friends-list-section').getByText('Bob').click();
      await pageB.getByTestId('friends-list-section').getByText('Alice').click();
      await expect(pageA.getByTestId('chat-page')).toBeVisible();
      await expect(pageB.getByTestId('chat-page')).toBeVisible();

      // Test dictionary greeting ('你好' -> 'Xin chào')
      await pageA.getByTestId('chat-input').fill('你好');
      await pageA.getByTestId('chat-send-btn').click();

      const peerMsg1 = pageB.getByTestId('message-peer').first();
      await expect(peerMsg1.getByTestId('message-text')).toHaveText('Xin chào');
      await peerMsg1.getByTestId('toggle-original-btn').click();
      await expect(peerMsg1.getByTestId('original-text')).toHaveText('你好');

      // Also test fallback translation ('今天天氣真好' -> '[→vi] 今天天氣真好')
      await pageA.getByTestId('chat-input').fill('今天天氣真好');
      await pageA.getByTestId('chat-send-btn').click();

      const peerMsg2 = pageB.getByTestId('message-peer').nth(1);
      await expect(peerMsg2.getByTestId('message-text')).toHaveText('[→vi] 今天天氣真好');
      await peerMsg2.getByTestId('toggle-original-btn').click();
      await expect(peerMsg2.getByTestId('original-text')).toHaveText('今天天氣真好');

      // 6. A initiates video call -> B accepts -> both <video> elements play remote stream (videoWidth > 0) -> A hangs up -> both return to chat
      await pageA.getByTestId('video-call-btn').click();
      await expect(pageA.getByTestId('video-stage')).toBeVisible();

      await expect(pageB.getByTestId('incoming-call-modal')).toBeVisible();
      await pageB.getByTestId('accept-call-btn').click();
      await expect(pageB.getByTestId('video-stage')).toBeVisible();

      // Wait for real P2P WebRTC remote streams on both sides
      await pageA.waitForFunction(() => {
        const video = document.querySelector<HTMLVideoElement>('[data-testid="remote-video"]');
        return Boolean(video && video.videoWidth > 0 && !video.paused);
      });
      await pageB.waitForFunction(() => {
        const video = document.querySelector<HTMLVideoElement>('[data-testid="remote-video"]');
        return Boolean(video && video.videoWidth > 0 && !video.paused);
      });

      // A hangs up -> both sides exit video stage and remain in chat view
      await pageA.getByTestId('hangup-btn').click();
      await expect(pageA.getByTestId('video-stage')).toBeHidden();
      await expect(pageB.getByTestId('video-stage')).toBeHidden();
      await expect(pageA.getByTestId('chat-messages')).toBeVisible();
      await expect(pageB.getByTestId('chat-messages')).toBeVisible();

      // 7. B blocks A -> A can no longer send messages or start a video call
      await pageB.getByTestId('chat-more-btn').click();
      await pageB.getByTestId('block-user-btn').click();
      await pageB.getByTestId('confirm-ok-btn').click();

      // B returns to friends list without Alice
      await expect(pageB.getByTestId('friends-list-section')).not.toContainText('Alice');

      // On A's open chat page, input and video call button become disabled with blocked notice
      await expect(pageA.getByTestId('chat-blocked-banner')).toBeVisible();
      await expect(pageA.getByTestId('chat-input')).toBeDisabled();
      await expect(pageA.getByTestId('video-call-btn')).toBeDisabled();
    } finally {
      await pair.close();
    }
  });

  test('same-browser two tabs using ?as=<name> work natively via localStorage & BroadcastChannel', async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      permissions: ['camera', 'microphone'],
    });
    const tab1 = await context.newPage();
    const tab2 = await context.newPage();

    try {
      await tab1.goto('./?as=alice');
      await tab1.getByTestId('login-lang-zh-TW').click();
      await tab1.getByTestId('demo-nickname-input').fill('AliceTab');
      await tab1.getByTestId('demo-login-btn').click();
      await tab1.getByTestId('nav-invite').click();
      const inviteLink = await tab1.getByTestId('invite-link-input').inputValue();

      // Open Tab 2 with ?as=bob first, then paste Alice's invite link (without ?as) — sessionStorage keeps bob's slot!
      await tab2.goto('./?as=bob');
      await tab2.getByTestId('login-lang-en').click();
      await tab2.getByTestId('demo-nickname-input').fill('BobTab');
      await tab2.getByTestId('demo-login-btn').click();
      await tab2.goto(inviteLink);

      await expect(tab2.getByTestId('add-friend-prompt')).toContainText('AliceTab');
      await tab2.getByTestId('send-friend-request-btn').click();

      await tab1.getByTestId('nav-friends').click();
      await tab1.getByTestId('accept-request-btn').click();
      await expect(tab1.getByTestId('friends-list-section')).toContainText('BobTab');

      await tab2.getByTestId('nav-friends').click();
      await expect(tab2.getByTestId('friends-list-section')).toContainText('AliceTab');
    } finally {
      await context.close();
    }
  });

  test('shows starting-camera state with cancel button while getUserMedia is pending and error if denied', async ({
    browser,
  }) => {
    const pair = await createDemoPair(browser);
    const { pageA, pageB, gotoA, gotoB } = pair;

    try {
      await gotoA('./');
      await pageA.getByTestId('login-lang-zh-TW').click();
      await pageA.getByTestId('demo-nickname-input').fill('CamA');
      await pageA.getByTestId('demo-login-btn').click();
      await pageA.getByTestId('nav-invite').click();
      const inviteLink = await pageA.getByTestId('invite-link-input').inputValue();

      await gotoB(inviteLink);
      await pageB.getByTestId('login-lang-en').click();
      await pageB.getByTestId('demo-nickname-input').fill('CamB');
      await pageB.getByTestId('demo-login-btn').click();
      await pageB.getByTestId('send-friend-request-btn').click();

      await pageA.getByTestId('nav-requests').click();
      await pageA.getByTestId('accept-request-btn').click();
      await pageA.getByTestId('nav-friends').click();
      await pageA.getByTestId('friends-list-section').getByText('CamB').click();

      // Stub getUserMedia to hang indefinitely so we can assert the pending state and cancel it
      await pageA.evaluate(() => {
        Object.defineProperty(navigator, 'mediaDevices', {
          configurable: true,
          value: {
            getUserMedia: () => new Promise(() => {}),
          },
        });
      });

      await pageA.getByTestId('video-call-btn').click();
      await expect(pageA.getByTestId('starting-camera-state')).toBeVisible();
      await expect(pageA.getByTestId('starting-camera-state')).toContainText('正在啟動相機…');
      await pageA.getByTestId('cancel-camera-btn').click();
      await expect(pageA.getByTestId('starting-camera-state')).toBeHidden();
      await expect(pageA.getByTestId('video-call-btn')).toBeEnabled();

      // Now stub getUserMedia to reject -> existing media permission error appears
      await pageA.evaluate(() => {
        Object.defineProperty(navigator, 'mediaDevices', {
          configurable: true,
          value: {
            getUserMedia: async () => {
              throw new DOMException('Denied', 'NotAllowedError');
            },
          },
        });
      });

      await pageA.getByTestId('video-call-btn').click();
      await expect(pageA.getByTestId('call-media-error')).toBeVisible();
      await expect(pageA.getByTestId('starting-camera-state')).toBeHidden();
    } finally {
      await pair.close();
    }
  });
});
