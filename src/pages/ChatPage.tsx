import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { Avatar } from '../components/Avatar';
import { ConfirmModal } from '../components/ConfirmModal';
import { Layout } from '../components/Layout';
import { VideoStage } from '../components/VideoStage';
import type { Language, Message, Profile, TranslationResult } from '../types/models';
import { buildRoomId } from '../utils/roomId';

interface MessageBubbleProps {
  message: Message;
  isOwn: boolean;
  readerLang: Language;
  translation?: TranslationResult;
}

function MessageBubble({ message, isOwn, readerLang, translation }: MessageBubbleProps) {
  const { t } = useI18n();
  const [showOriginal, setShowOriginal] = useState(false);

  if (message.lang === 'system') {
    const label =
      message.body === 'missed_call'
        ? t('systemMissedCall')
        : message.body === 'call_declined'
          ? t('systemCallDeclined')
          : message.body;
    return (
      <div className="msg-system" data-testid="system-message">
        {label}
      </div>
    );
  }

  const needsTranslation = !isOwn && message.lang !== readerLang;
  const displayText = needsTranslation
    ? (translation?.translatedText ?? t('translating'))
    : message.body;
  const isUntranslated = needsTranslation && Boolean(translation?.untranslated);
  const canExpandOriginal = needsTranslation && Boolean(translation) && !isUntranslated;

  return (
    <div
      className={`msg-row ${isOwn ? 'msg-row--own' : 'msg-row--peer'}`}
      data-testid={isOwn ? 'message-own' : 'message-peer'}
    >
      <div className={`msg-bubble ${isOwn ? 'msg-bubble--own' : 'msg-bubble--peer'}`}>
        <div className="msg-bubble__text" data-testid="message-text">
          {displayText}
        </div>

        {isUntranslated && (
          <div className="msg-bubble__meta">
            <span className="pill pill--warn">{t('untranslatedBadge')}</span>
          </div>
        )}

        {canExpandOriginal && (
          <div className="msg-bubble__original-wrap">
            <button
              type="button"
              className="msg-bubble__toggle"
              onClick={() => setShowOriginal((v) => !v)}
              data-testid="toggle-original-btn"
            >
              {showOriginal ? t('hideOriginal') : t('showOriginal')}
            </button>
            {showOriginal && (
              <div className="msg-bubble__original" data-testid="original-text">
                {message.body}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function ChatPage() {
  const { friendId = '' } = useParams<{ friendId: string }>();
  const navigate = useNavigate();
  const {
    bundle,
    profile,
    friends,
    onlineUserIds,
    typingByRoom,
    retentionDays,
    call,
    startCall,
    removeFriend,
    blockUser,
    sendTyping,
    clearCallError,
  } = useApp();
  const { t } = useI18n();

  const [messages, setMessages] = useState<Message[]>([]);
  const [translations, setTranslations] = useState<Record<string, TranslationResult>>({});
  const [peerProfile, setPeerProfile] = useState<Profile | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'remove' | 'block' | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const friendship = useMemo(
    () => friends.find((f) => f.userA === friendId || f.userB === friendId) ?? null,
    [friends, friendId],
  );
  const isFriend = Boolean(friendship);

  const roomId = useMemo(() => {
    if (!profile || !friendId || profile.id === friendId) return '';
    return buildRoomId(profile.id, friendId);
  }, [profile, friendId]);

  // Keep peerProfile even if friend is removed/blocked mid-chat so header renders cleanly
  useEffect(() => {
    if (friendship?.friendProfile) {
      setPeerProfile(friendship.friendProfile);
    } else if (friendId) {
      bundle.backend.profiles
        .getProfile(friendId)
        .then((p) => {
          if (p) setPeerProfile(p);
        })
        .catch(() => {});
    }
  }, [friendship, friendId, bundle.backend.profiles]);

  // Load messages + subscribe to new ones
  useEffect(() => {
    if (!roomId || !profile) return;
    let active = true;

    bundle.backend.messages
      .listMessages(roomId, retentionDays)
      .then((list) => {
        if (active) setMessages(list);
      })
      .catch(() => {});

    const unsub = bundle.backend.messages.subscribeRoom(roomId, (msg) => {
      if (!active) return;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });

    return () => {
      active = false;
      unsub();
    };
  }, [bundle.backend.messages, roomId, profile, retentionDays]);

  // Translate incoming messages into reader's language (cached)
  useEffect(() => {
    if (!profile) return;
    const targetLang = profile.lang;
    let active = true;

    const toTranslate = messages.filter(
      (msg) =>
        msg.senderId !== profile.id &&
        msg.lang !== 'system' &&
        msg.lang !== targetLang &&
        !translations[`${msg.id}:${targetLang}`],
    );

    for (const msg of toTranslate) {
      const cacheKey = `${msg.id}:${targetLang}`;
      const immediate = bundle.translationCache.getCached(msg.id, targetLang);
      if (immediate) {
        setTranslations((prev) => ({ ...prev, [cacheKey]: immediate }));
        continue;
      }

      bundle.translationCache
        .translateMessage(msg, targetLang)
        .then((res) => {
          if (active) {
            setTranslations((prev) => ({ ...prev, [cacheKey]: res }));
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [messages, profile, bundle.translationCache, translations]);

  // Scroll to newest message
  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  if (!profile) return null;

  const peerName = peerProfile?.displayName ?? 'Friend';
  const isOnline = isFriend && onlineUserIds.has(friendId);
  const isPeerTyping = isFriend && Boolean(typingByRoom[roomId]);
  const showVideoStage =
    call.peerId === friendId && call.state !== 'idle' && call.state !== 'ringing';

  const handleDraftChange = (value: string) => {
    setDraft(value);
    if (!isFriend || !roomId) return;
    sendTyping(roomId, friendId, value.trim().length > 0);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      sendTyping(roomId, friendId, false);
    }, 2500);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !roomId || !isFriend || sending) return;

    setSending(true);
    setSendError(null);
    setDraft('');
    sendTyping(roomId, friendId, false);

    try {
      const sent = await bundle.backend.messages.sendMessage(
        roomId,
        profile.id,
        text,
        profile.lang,
      );
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
    } catch {
      setSendError(t('chatBlockedNotice'));
      setDraft(text);
    } finally {
      setSending(false);
    }
  };

  const handleStartCall = async () => {
    if (!isFriend || !roomId) return;
    clearCallError();
    await startCall(friendId, roomId);
  };

  const handleConfirmAction = async () => {
    const action = confirmAction;
    setConfirmAction(null);
    setMenuOpen(false);
    if (action === 'remove') {
      await removeFriend(friendId);
      navigate('/friends');
    } else if (action === 'block') {
      await blockUser(friendId);
      navigate('/friends');
    }
  };

  return (
    <Layout hideNav fullHeight>
      <div className="chat-page" data-testid="chat-page">
        <header className="chat-header">
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => navigate('/friends')}
            data-testid="chat-back-btn"
          >
            ← {t('chatBack')}
          </button>

          <div className="chat-header__peer">
            <Avatar name={peerName} seed={friendId} size="sm" online={isOnline} />
            <div className="chat-header__meta">
              <div className="chat-header__name" data-testid="chat-peer-name">
                {peerName}
              </div>
              <div className={`chat-header__status ${isOnline ? 'status-online' : 'muted'}`}>
                {isOnline ? t('online') : t('offline')}
              </div>
            </div>
          </div>

          <div className="chat-header__actions">
            <button
              type="button"
              className="btn btn--primary btn--sm"
              disabled={!isFriend || call.state !== 'idle'}
              onClick={handleStartCall}
              data-testid="video-call-btn"
            >
              {t('startVideoCall')}
            </button>

            <div className="menu-wrap">
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setMenuOpen((o) => !o)}
                data-testid="chat-more-btn"
                aria-label={t('moreActions')}
              >
                ⋯
              </button>
              {menuOpen && (
                <div className="dropdown-menu" data-testid="chat-more-menu">
                  {isFriend && (
                    <button
                      type="button"
                      className="dropdown-menu__item"
                      onClick={() => setConfirmAction('remove')}
                      data-testid="remove-friend-btn"
                    >
                      {t('removeFriend')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="dropdown-menu__item dropdown-menu__item--danger"
                    onClick={() => setConfirmAction('block')}
                    data-testid="block-user-btn"
                  >
                    {t('blockUser')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {call.errorCode === 'media_permission' && (
          <div className="banner-alert banner-alert--error">{t('mediaPermissionError')}</div>
        )}
        {call.errorCode === 'blocked_or_not_friend' && (
          <div className="banner-alert banner-alert--error">{t('chatBlockedNotice')}</div>
        )}

        {showVideoStage && <VideoStage peerName={peerName} />}

        <div className="chat-messages" data-testid="chat-messages">
          {messages.length === 0 ? (
            <div className="chat-empty muted">{t('chatEmpty')}</div>
          ) : (
            messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                isOwn={msg.senderId === profile.id}
                readerLang={profile.lang}
                translation={translations[`${msg.id}:${profile.lang}`]}
              />
            ))
          )}
          <div ref={listEndRef} />
        </div>

        {isPeerTyping && (
          <div className="chat-typing muted" data-testid="typing-indicator">
            {t('typing')}
          </div>
        )}

        {(!isFriend || sendError) && (
          <div className="banner-alert banner-alert--error" data-testid="chat-blocked-banner">
            {sendError ?? t('chatBlockedNotice')}
          </div>
        )}

        <form className="chat-composer" onSubmit={handleSend} data-testid="chat-composer">
          <input
            type="text"
            className="input chat-composer__input"
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            placeholder={t('chatPlaceholder')}
            disabled={!isFriend}
            maxLength={4000}
            data-testid="chat-input"
          />
          <button
            type="submit"
            className="btn btn--primary"
            disabled={!isFriend || !draft.trim() || sending}
            data-testid="chat-send-btn"
          >
            {t('send')}
          </button>
        </form>
      </div>

      <ConfirmModal
        open={confirmAction !== null}
        message={confirmAction === 'block' ? t('blockUserConfirm') : t('removeFriendConfirm')}
        confirmLabel={confirmAction === 'block' ? t('blockUser') : t('removeFriend')}
        cancelLabel={t('decline')}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmAction(null)}
      />
    </Layout>
  );
}
