import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { createDemoPair } from './helpers/demoBridge';

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'e2e/screenshots');

test.describe('Stitch Design Reference Screenshots (390x844, Demo mode)', () => {
  test('captures all 8 screens at 390x844 for visual comparison', async ({ browser }) => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    const mobileViewport = { width: 390, height: 844 };

    const pair = await createDemoPair(browser, {
      viewportA: mobileViewport,
      viewportB: mobileViewport,
    });
    const { pageA, pageB, gotoA, gotoB } = pair;

    try {
      // Screen 1: Login
      await gotoA('./');
      await pageA.getByTestId('login-lang-en').click();
      await expect(pageA.getByTestId('demo-nickname-input')).toBeVisible();
      await pageA.screenshot({
        path: path.join(SCREENSHOT_DIR, '1._login.png'),
      });

      // Sign in A (Mei-Ling, English)
      await pageA.getByTestId('demo-nickname-input').fill('Mei-Ling');
      await pageA.getByTestId('demo-login-btn').click();
      await expect(pageA.getByTestId('friends-list-section')).toBeVisible();

      // Screen 3: Invite Friends
      await pageA.getByTestId('nav-invite').click();
      await expect(pageA.getByTestId('invite-qr')).toBeVisible();
      const inviteLink = await pageA.getByTestId('invite-link-input').inputValue();
      await pageA.screenshot({
        path: path.join(SCREENSHOT_DIR, '3._invite_friends.png'),
      });

      // User B (Linh Nguyen, Vietnamese) opens invite link & sends request
      await gotoB(inviteLink);
      await pageB.getByTestId('login-lang-vi').click();
      await pageB.getByTestId('demo-nickname-input').fill('Linh Nguyen');
      await pageB.getByTestId('demo-login-btn').click();
      await expect(pageB.getByTestId('add-friend-prompt')).toContainText('Mei-Ling');
      await pageB.getByTestId('send-friend-request-btn').click();
      await expect(pageB.getByTestId('request-sent-notice')).toBeVisible();

      // Screen 4: Friend Requests (on A's Requests tab)
      await pageA.getByTestId('nav-requests').click();
      await expect(pageA.getByTestId('incoming-requests-section')).toContainText('Linh Nguyen');
      await pageA.screenshot({
        path: path.join(SCREENSHOT_DIR, '4._friend_request.png'),
      });

      // Accept request so A & B become friends
      await pageA.getByTestId('accept-request-btn').click();
      await pageB.getByTestId('nav-friends').click();
      await expect(pageB.getByTestId('friends-list-section')).toContainText('Mei-Ling');

      // B opens chat with A and sends messages so A's friends list shows preview, time & unread badge
      await pageB.getByTestId('friends-list-section').getByText('Mei-Ling').click();
      await expect(pageB.getByTestId('chat-page')).toBeVisible();
      await pageB.getByTestId('chat-input').fill('Bạn khỏe không?');
      await pageB.getByTestId('chat-send-btn').click();
      await pageB.getByTestId('chat-input').fill('Chúng ta gọi video được không?');
      await pageB.getByTestId('chat-send-btn').click();

      // Screen 2: Friends List (with online status, language badge, translated preview, unread count)
      await pageA.getByTestId('nav-friends').click();
      await expect(pageA.getByTestId('friends-list-section')).toContainText('Linh Nguyen');
      // Wait for translated preview to populate
      await expect(pageA.getByTestId('friends-list-section')).toContainText('Can we video call?');
      await pageA.screenshot({
        path: path.join(SCREENSHOT_DIR, '2._friends_list.png'),
      });

      // Screen 5: Chat Room (A opens chat, replies, expands original on 2nd message, B types)
      await pageA.getByTestId('friends-list-section').getByText('Linh Nguyen').click();
      await expect(pageA.getByTestId('chat-page')).toBeVisible();
      await expect(pageA.getByTestId('message-peer').first().getByTestId('message-text')).toHaveText(
        'How are you?',
      );
      await pageA.getByTestId('chat-input').fill('Good morning! Let us call tonight.');
      await pageA.getByTestId('chat-send-btn').click();
      await pageA.getByTestId('message-peer').nth(1).getByTestId('toggle-original-btn').click();
      await expect(pageA.getByTestId('message-peer').nth(1).getByTestId('original-text')).toBeVisible();

      // Show typing indicator from Linh
      await pageB.getByTestId('chat-input').fill('Okay');
      await expect(pageA.getByTestId('typing-indicator')).toBeVisible();
      await pageA.screenshot({
        path: path.join(SCREENSHOT_DIR, '5._chat_room.png'),
      });
      await pageB.getByTestId('chat-input').fill('');

      // Screen 7: Incoming Call (B calls A so A sees "Linh Nguyen is calling…" matching Stitch)
      await pageB.getByTestId('video-call-btn').click();
      await expect(pageB.getByTestId('video-stage')).toBeVisible();
      await expect(pageA.getByTestId('incoming-call-modal')).toBeVisible();
      // Let entrance animation settle before screenshot
      await pageA.waitForTimeout(300);
      await pageA.screenshot({
        path: path.join(SCREENSHOT_DIR, '7._incoming_call.png'),
      });

      // Screen 6: Video Call (A accepts, wait for live remote video, screenshot A)
      await pageA.getByTestId('accept-call-btn').click();
      await pageA.waitForFunction(() => {
        const video = document.querySelector<HTMLVideoElement>('[data-testid="remote-video"]');
        return Boolean(video && video.videoWidth > 0 && !video.paused);
      });
      await pageA.screenshot({
        path: path.join(SCREENSHOT_DIR, '6._video_call.png'),
      });

      // End call and capture Screen 8: Settings
      await pageA.getByTestId('hangup-btn').click();
      await expect(pageA.getByTestId('video-stage')).toBeHidden();
      await pageA.getByTestId('chat-back-btn').click();
      await pageA.getByTestId('nav-settings').click();
      await expect(pageA.getByTestId('settings-name-input')).toBeVisible();
      await pageA.screenshot({
        path: path.join(SCREENSHOT_DIR, '8._settings.png'),
      });
    } finally {
      await pair.close();
    }
  });
});
