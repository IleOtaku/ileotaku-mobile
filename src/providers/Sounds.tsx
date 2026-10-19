import { createContext, useCallback, useContext, useEffect, useRef, type PropsWithChildren } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { usePathname } from 'expo-router';
import { useExperience } from './Experience';
import { useSession } from './Session';
import { useSocial } from './Social';
import { audioActivity } from '@/lib/audioActivity';
import { subscribeStories } from '@/lib/stories';
export const soundSources = {
  notification: require('../../assets/sounds/notification.mp3'), incoming: require('../../assets/sounds/message.mp3'),
  outgoing: require('../../assets/sounds/message-out.mp3'), story: require('../../assets/sounds/story.mp3'),
  ended: require('../../assets/sounds/call-ended.mp3'), ringtone: require('../../assets/sounds/ringtone.mp3'),
};
export type SoundKind = keyof typeof soundSources;
const Context = createContext<(kind: SoundKind) => void>(() => {});
export const useSounds = () => useContext(Context);
export function SoundsProvider({ children }: PropsWithChildren) {
  const { preferences } = useExperience(), { user, profile } = useSession(), social = useSocial(), pathname = usePathname();
  const players = useRef<Partial<Record<SoundKind, AudioPlayer>>>({});
  const current = useRef({ preferences, following: profile?.following || [] });
  useEffect(() => { current.current = { preferences, following: profile?.following || [] }; }, [preferences, profile?.following]);
  const play = useCallback((kind: SoundKind) => {
    const settings = current.current.preferences;
    if (!settings.interfaceSounds || settings.soundVolume <= 0 || AppState.currentState !== 'active' || audioActivity()) return;
    const player = players.current[kind] ??= createAudioPlayer(soundSources[kind]);
    player.volume = settings.soundVolume * (kind === 'outgoing' || kind === 'ended' ? 0.85 : kind === 'story' ? 0.7 : 1);
    void player.seekTo(0).then(() => { if (AppState.currentState === 'active' && !audioActivity() && current.current.preferences.interfaceSounds) player.play(); }).catch(() => {});
  }, []);
  useEffect(() => {
    const bank = players.current;
    const event = DeviceEventEmitter.addListener('ileotaku:sound', (kind: SoundKind) => { if (Object.hasOwn(soundSources, kind)) play(kind); });
    const interrupt = DeviceEventEmitter.addListener('ileotaku:media-interruption', () => Object.values(bank).forEach(player => player?.pause()));
    return () => { event.remove(); interrupt.remove(); Object.values(bank).forEach(player => player?.remove()); players.current = {}; };
  }, [play]);
  const baseline = useRef<{ uid?: string; chats?: Map<string, string>; alerts?: Set<string> }>({});
  useEffect(() => {
    if (!user || social.uid !== user.uid) { baseline.current = {}; return; }
    if (baseline.current.uid !== user.uid) baseline.current = { uid: user.uid };
    if (social.loading) return;
    const previous = baseline.current.chats;
    baseline.current.chats = new Map(social.conversations.map(chat => [chat.id, chat.lastMessageAt || '']));
    if (!previous) return;
    const chat = social.conversations.find(chat => {
      const mute = chat.mutedBy?.[user.uid];
      return chat.lastMessageAt && chat.lastMessageAt !== previous.get(chat.id) && Date.parse(chat.lastMessageAt) > Date.now() - 30000 && chat.lastSenderId !== user.uid && !(mute && (mute.until === 'forever' || Date.parse(mute.until) > Date.now()));
    });
    if (chat) play(pathname === `/chat/${chat.id}` ? 'incoming' : 'notification');
  }, [social.conversations, social.loading, social.uid, user, pathname, play]);
  useEffect(() => {
    if (!user || social.uid !== user.uid) return;
    const previous = baseline.current.alerts;
    baseline.current.alerts = new Set(social.notifications.map(item => item.id));
    if (previous && social.notifications.some(item => !previous.has(item.id) && !item.isRead && Date.parse(item.createdAt) > Date.now() - 30000)) play('notification');
  }, [user, social.uid, social.notifications, play]);
  useEffect(() => {
    if (!user) return;
    let seen: Set<string> | undefined;
    return subscribeStories(stories => {
      const fresh = seen && stories.some(story => !seen!.has(story.id) && current.current.following.includes(story.uid) && Date.parse(story.createdAt) > Date.now() - 30000);
      seen = new Set(stories.map(story => story.id));
      if (fresh) play('story');
    }, () => {});
  }, [user, play]);
  return <Context.Provider value={play}>{children}</Context.Provider>;
}
