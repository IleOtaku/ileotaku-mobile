import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';
import { setPresence } from '@/lib/presence';
import { updateLastActive } from '@/lib/people';
import { subscribeToConversations } from '@/lib/messages';
import { subscribeToNotifications } from '@/lib/notifications';
import { readableError } from '@/lib/policy';
import type { AppNotification, Conversation } from '@/shared/webTypes';
import { useSession } from './Session';
interface SocialState {
  uid?: string;
  conversations: Conversation[];
  notifications: AppNotification[];
  unread: number;
  alerts: number;
  loading: boolean;
  error: string;
}
const empty = (uid?: string): SocialState => ({
  uid,
  conversations: [],
  notifications: [],
  unread: 0,
  alerts: 0,
  loading: !!uid,
  error: '',
});
const Context = createContext<SocialState>(empty());
export function SocialProvider({ children }: PropsWithChildren) {
  const { user } = useSession(),
    uid = user?.uid,
    [state, setState] = useState<SocialState>(empty);
  useEffect(() => {
    if (!uid) return;
    const active = () => { if (AppState.currentState === 'active') { void setPresence(uid, true).catch(() => {}); void updateLastActive(uid).catch(() => {}); } };
    active(); const timer = setInterval(active, 45000), listener = AppState.addEventListener('change', state => { if (state === 'active') active(); else void setPresence(uid, false).catch(() => {}); });
    return () => { clearInterval(timer); listener.remove(); void setPresence(uid, false).catch(() => {}); };
  }, [uid]);
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    const scoped = (previous: SocialState) =>
      previous.uid === uid ? previous : empty(uid);
    const chats = subscribeToConversations(
      uid,
      (conversations) => {
        if (alive)
          setState((previous) => ({
            ...scoped(previous),
            conversations,
            unread: conversations.reduce(
              (sum, chat) => sum + (chat.unreadCounts?.[uid] ?? 0),
              0,
            ),
            loading: false,
            error: '',
          }));
      },
      (error) => {
        if (alive)
          setState((previous) => ({
            ...scoped(previous),
            loading: false,
            error: readableError(error),
          }));
      },
    );
    const alerts = subscribeToNotifications(uid, (snapshot) => {
      if (alive)
        setState((previous) => ({
          ...scoped(previous),
          notifications: snapshot.notifications,
          alerts: snapshot.unreadCount,
        }));
    });
    return () => {
      alive = false;
      chats();
      alerts();
    };
  }, [uid]);
  return (
    <Context.Provider value={state.uid === uid && uid ? state : empty(uid)}>
      {children}
    </Context.Provider>
  );
}
export function useSocial() {
  return useContext(Context);
}
