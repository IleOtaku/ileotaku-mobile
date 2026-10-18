import emojiRegex from 'emoji-regex';
import type { Conversation, DMMessage } from '@/shared/webTypes';
export function emojiOnly(text: string): string[] {
  const trimmed = text.trim(),
    expression = emojiRegex();
  const matches = [...trimmed.matchAll(expression)].map((match) => match[0]);
  return matches.length > 0 &&
    matches.length <= 3 &&
    !trimmed.replace(expression, '').trim()
    ? matches
    : [];
}
export function messageVisible(
  message: DMMessage,
  uid: string,
  now = Date.now(),
) {
  return (
    !message.deletedFor?.includes(uid) &&
    !message.viewSettings?.hiddenFor?.includes(uid) &&
    (message.isKept ||
      !message.expiresAt ||
      Date.parse(message.expiresAt) > now)
  );
}
export function conversationTitle(conversation: Conversation, uid: string) {
  const other = conversation.participants.find((id) => id !== uid) ?? uid;
  return conversation.type === 'group'
    ? conversation.name || 'Your circle'
    : conversation.nicknames?.[uid]?.[other] ||
        conversation.participantNames?.[other] ||
        'Reader';
}
export function clock(seconds: number) {
  const value = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}
export function safeChatColor(value: string | undefined, fallback: string) {
  return value && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
}
