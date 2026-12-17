import { expect, test } from '@playwright/test';
import { createDemoPair } from './helpers/demoBridge';

test.describe('Mobile layout (390x844)', () => {
  test('video stage and chat input are simultaneously visible and unobstructed during active call', async ({
    browser,
  }) => {
    const mobileViewport = { width: 390, height: 844 };
    const pair = await createDemoPair(browser, {
      viewportA: mobileViewport,
      viewportB: mobileViewport,
    });
    const { pageA, pageB, gotoA, gotoB } = pair;

    try {
      // Login A and B
      await gotoA('./');
      await pageA.getByTestId('login-lang-select').selectOption('zh-TW');
      await pageA.getByTestId('demo-nickname-input').fill('MobileA');
      await pageA.getByTestId('demo-login-btn').click();
      await pageA.getByTestId('nav-invite').click();
      const inviteLink = await pageA.getByTestId('invite-link-input').inputValue();

      await gotoB(inviteLink);
      await pageB.getByTestId('login-lang-select').selectOption('en');
      await pageB.getByTestId('demo-nickname-input').fill('MobileB');
      await pageB.getByTestId('demo-login-btn').click();
      await pageB.getByTestId('send-friend-request-btn').click();

      await pageA.getByTestId('nav-friends').click();
      await pageA.getByTestId('accept-request-btn').click();
      await pageA.getByTestId('friends-list-section').getByText('MobileB').click();

      await pageB.getByTestId('nav-friends').click();
      await pageB.getByTestId('friends-list-section').getByText('MobileA').click();

      // Start and accept video call
      await pageA.getByTestId('video-call-btn').click();
      await pageB.getByTestId('accept-call-btn').click();

      await pageA.waitForFunction(() => {
        const video = document.querySelector<HTMLVideoElement>('[data-testid="remote-video"]');
        return Boolean(video && video.videoWidth > 0);
      });

      // Verify layout geometry on 390x844 viewport
      const geometry = await pageA.evaluate(() => {
        const videoStage = document.querySelector<HTMLElement>('[data-testid="video-stage"]');
        const input = document.querySelector<HTMLInputElement>('[data-testid="chat-input"]');
        if (!videoStage || !input) return null;

        const vRect = videoStage.getBoundingClientRect();
        const iRect = input.getBoundingClientRect();

        // Check center point of input is actually the input (not covered by another element)
        const centerX = iRect.left + iRect.width / 2;
        const centerY = iRect.top + iRect.height / 2;
        const topElement = document.elementFromPoint(centerX, centerY);

        return {
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          docScrollWidth: document.documentElement.scrollWidth,
          vRect: { top: vRect.top, bottom: vRect.bottom, left: vRect.left, right: vRect.right, height: vRect.height },
          iRect: { top: iRect.top, bottom: iRect.bottom, left: iRect.left, right: iRect.right, height: iRect.height },
          inputIsTopmost: topElement === input,
        };
      });

      expect(geometry).not.toBeNull();
      // No horizontal overflow
      expect(geometry!.docScrollWidth).toBeLessThanOrEqual(geometry!.viewportWidth);
      // Video stage is visible within viewport
      expect(geometry!.vRect.height).toBeGreaterThanOrEqual(180);
      expect(geometry!.vRect.top).toBeGreaterThanOrEqual(0);
      expect(geometry!.vRect.bottom).toBeLessThan(geometry!.iRect.top);
      // Input box is fully inside viewport and NOT covered by any other element
      expect(geometry!.iRect.top).toBeGreaterThan(geometry!.vRect.bottom);
      expect(geometry!.iRect.bottom).toBeLessThanOrEqual(geometry!.viewportHeight);
      expect(geometry!.inputIsTopmost).toBe(true);

      // Verify user can actually type and send while video call is active on mobile
      await pageA.getByTestId('chat-input').fill('早安');
      await pageA.getByTestId('chat-send-btn').click();
      await expect(pageB.getByTestId('message-peer').first().getByTestId('message-text')).toHaveText(
        'Good morning',
      );

      await pageA.getByTestId('hangup-btn').click();
      await expect(pageA.getByTestId('video-stage')).toBeHidden();
      await expect(pageB.getByTestId('video-stage')).toBeHidden();
    } finally {
      await pair.close();
    }
  });
});
