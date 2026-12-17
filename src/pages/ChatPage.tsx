import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { Avatar } from '../components/Avatar';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  ArrowBackIcon,
  MoreVertIcon,
  SendIcon,
  TranslateIcon,
  VideocamIcon,
} from '../components/Icons';
import { Layout } from '../components/Layout';
import { VideoStage } from '../components/VideoStage';
import type { Language, Message, Profile, TranslationResult } from '../types/models';
import { formatMessageTime, getLanguageMeta } from '../utils/language';
import { buildRoomId } from '../utils/roomId';

interface MessageBubbleProps {
  message: Message;
  isOwn: boolean;
  readerLang: Language;
  uiLang: Language;
  compact: boolean;
  translation?: TranslationResult;
}

function MessageBubble({
  message,
  isOwn,
  readerLang,
  uiLang,
  compact,
  translation,
}: MessageBubbleProps) {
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

  const msgLangMeta = getLanguageMeta(message.lang);
  const needsTranslation = !isOwn && message.lang !== readerLang;
  const displayText = needsTranslation
    ? (translation?.translatedText ?? t('translating'))
    : message.body;
  const isUntranslated = needsTranslation && Boolean(translation?.untranslated);
  const canExpandOriginal = needsTranslation && Boolean(translation) && !isUntranslated;
  const timeText = formatMessageTime(message.createdAt, uiLang);

  return (
    <div
      className={`msg-row ${isOwn ? 'msg-row--own' : 'msg-row--peer'} ${
        compact ? 'msg-row--compact' : ''
      }`}
      data-testid={isOwn ? 'message-own' : 'message-peer'}
    >
      <div
        className={`msg-bubble ${isOwn ? 'msg-bubble--own' : 'msg-bubble--peer'} ${
          compact ? 'msg-bubble--compact' : ''
        }`}
      >
        <p className="msg-bubble__text" data-testid="message-text">
          {displayText}
        </p>

        {isUntranslated && (
          <div className="msg-bubble__meta">
            <span className="pill pill--warn">{t('untranslatedBadge')}</span>
          </div>
        )}

        {canExpandOriginal && compact && (
          <p className="msg-bubble__compact-original" data-testid="original-text">
            <span className="msg-bubble__orig-region">{msgLangMeta.region}</span> {message.body}
          </p>
        )}

        {canExpandOriginal && !compact && (
          <div className="msg-bubble__original-wrap">
            <button
              type="button"
              className="msg-bubble__toggle"
              onClick={() => setShowOriginal((v) => !v)}
              data-testid="toggle-original-btn"
            >
              <TranslateIcon size={14} />
              <span>{showOriginal ? t('hideOriginal') : t('showOriginal')}</span>
            </button>
            {showOriginal && (
              <div className="msg-bubble__original-box">
                <span className="msg-bubble__original-lang">
                  <span className="msg-bubble__orig-region">{msgLangMeta.region}</span>{' '}
                  {t('originalLangLabel', { lang: msgLangMeta.nativeName })}
                </span>
                <p className="msg-bubble__original" data-testid="original-text">
                  {message.body}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {!compact && (
        <span className="msg-timestamp tabular-nums">
          {isOwn
            ? `${timeText} · ${t('sentInLang', { lang: msgLangMeta.nativeName })}`
            : timeText}
        </span>
      )}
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
    hangUp,
    removeFriend,
    blockUser,
    sendTyping,
    clearCallError,
    markRoomRead,
  } = useApp();
  const { lang: uiLang, t } = useI18n();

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

  // Mark room read on mount & whenever new messages arrive
  useEffect(() => {
    if (roomId) {
      markRoomRead(roomId);
    }
  }, [roomId, messages.length, markRoomRead]);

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
  const myLangMeta = getLanguageMeta(profile.lang);
  const peerLangMeta = getLanguageMeta(peerProfile?.lang ?? profile.lang);
  const isOnline = isFriend && onlineUserIds.has(friendId);
  const isPeerTyping = isFriend && Boolean(typingByRoom[roomId]);
  const isStartingCamera = call.peerId === friendId && call.state === 'starting_media';
  const showVideoStage =
    call.peerId === friendId &&
    call.state !== 'idle' &&
    call.state !== 'ringing' &&
    call.state !== 'starting_media';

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

  const todayBannerText =
    peerProfile && peerProfile.lang !== profile.lang
      ? t('chatTodayAutoTranslate', {
          peerLang: peerLangMeta.nativeName,
          myLang: myLangMeta.nativeName,
        })
      : t('chatTodaySameLang', { lang: myLangMeta.nativeName });

  return (
    <Layout hideNav fullHeight>
      <div className={`chat-page ${showVideoStage ? 'chat-page--in-call' : ''}`} data-testid="chat-page">
        {!showVideoStage && (
          <header className="chat-header">
            <div className="chat-header__left">
              <button
                type="button"
                className="icon-btn"
                onClick={() => navigate('/friends')}
                aria-label={t('chatBack')}
                data-testid="chat-back-btn"
              >
                <ArrowBackIcon size={22} />
              </button>

              <Avatar name={peerName} seed={friendId} size="sm" online={isOnline} />

              <div className="chat-header__meta">
                <h1 className="chat-header__name" data-testid="chat-peer-name">
                  {peerName}
                </h1>
                <p className={`chat-header__status ${isOnline ? 'status-online' : 'muted'}`}>
                  {isOnline ? t('online') : t('offline')} ·{' '}
                  <span className="chat-header__region">{peerLangMeta.region}</span>{' '}
                  {peerLangMeta.nativeName}
                </p>
              </div>
            </div>

            <div className="chat-header__actions">
              <button
                type="button"
                className="icon-btn icon-btn--primary"
                disabled={!isFriend || call.state !== 'idle'}
                onClick={handleStartCall}
                aria-label={t('startVideoCall')}
                title={t('startVideoCall')}
                data-testid="video-call-btn"
              >
                <VideocamIcon size={20} />
              </button>

              <div className="menu-wrap">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setMenuOpen((o) => !o)}
                  data-testid="chat-more-btn"
                  aria-label={t('moreActions')}
                >
                  <MoreVertIcon size={20} />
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
        )}

        {isStartingCamera && (
          <div className="starting-camera-bar" role="status" data-testid="starting-camera-state">
            <div className="starting-camera-bar__left">
              <span className="spinner" aria-hidden="true" />
              <span className="starting-camera-bar__text">{t('startingCamera')}</span>
            </div>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => hangUp()}
              data-testid="cancel-camera-btn"
            >
              {t('cancel')}
            </button>
          </div>
        )}

        {call.errorCode === 'media_permission' && (
          <div className="banner-alert banner-alert--error" data-testid="call-media-error">
            {t('mediaPermissionError')}
          </div>
        )}
        {call.errorCode === 'blocked_or_not_friend' && (
          <div className="banner-alert banner-alert--error">{t('chatBlockedNotice')}</div>
        )}

        {showVideoStage && <VideoStage peerName={peerName} />}

        <div
          className={`chat-messages ${showVideoStage ? 'chat-messages--in-call' : ''}`}
          data-testid="chat-messages"
        >
          {showVideoStage ? (
            <div className="live-chat-label">
              {t('liveChatHeader', {
                peerLang: `${peerLangMeta.region} ${peerLangMeta.nativeName}`,
                myLang: `${myLangMeta.region} ${myLangMeta.nativeName}`,
              })}
            </div>
          ) : (
            <div className="chat-day-pill-wrap">
              <span className="chat-day-pill">{todayBannerText}</span>
            </div>
          )}

          {messages.length === 0 ? (
            <div className="chat-empty muted">{t('chatEmpty')}</div>
          ) : (
            messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                isOwn={msg.senderId === profile.id}
                readerLang={profile.lang}
                uiLang={uiLang}
                compact={showVideoStage}
                translation={translations[`${msg.id}:${profile.lang}`]}
              />
            ))
          )}

          {isPeerTyping && (
            <div className="chat-typing-row" data-testid="typing-indicator">
              <div className="typing-dots" aria-hidden="true">
                <span className="typing-dots__dot" />
                <span className="typing-dots__dot" />
                <span className="typing-dots__dot" />
              </div>
              <span className="chat-typing-row__text">
                {t('typingWithName', { name: peerName })}
              </span>
            </div>
          )}

          <div ref={listEndRef} />
        </div>

        {(!isFriend || sendError) && (
          <div className="banner-alert banner-alert--error" data-testid="chat-blocked-banner">
            {sendError ?? t('chatBlockedNotice')}
          </div>
        )}

        <form className="chat-composer" onSubmit={handleSend} data-testid="chat-composer">
          <span className="composer-lang-chip" aria-hidden="true">
            <span className="composer-lang-chip__region">{myLangMeta.region}</span>{' '}
            {myLangMeta.compactLabel}
          </span>

          <input
            type="text"
            className="chat-composer__input"
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            placeholder={
              showVideoStage
                ? t('chatPlaceholder')
                : t('chatPlaceholderPeer', { name: peerName, lang: myLangMeta.nativeName })
            }
            disabled={!isFriend}
            maxLength={4000}
            data-testid="chat-input"
          />

          <button
            type="submit"
            className="icon-btn icon-btn--primary"
            disabled={!isFriend || !draft.trim() || sending}
            aria-label={t('send')}
            data-testid="chat-send-btn"
          >
            <SendIcon size={20} />
          </button>
        </form>
      </div>

      <ConfirmModal
        open={confirmAction !== null}
        message={confirmAction === 'block' ? t('blockUserConfirm') : t('removeFriendConfirm')}
        confirmLabel={confirmAction === 'block' ? t('blockUser') : t('removeFriend')}
        cancelLabel={t('cancel')}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmAction(null)}
      />
    </Layout>
  );
}
