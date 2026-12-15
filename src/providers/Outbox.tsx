import { createContext, useContext, useEffect, useState, useSyncExternalStore, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { OutboxEngine, type OutgoingMessage, type NewOutgoingMessage } from '@/lib/outboxCore';
import { sendDM } from '@/lib/messages';
import { storePrivateText, uploadMessageAttachment } from '@/lib/messageMedia';
import { releaseScheduled } from '@/lib/scheduledMessages';
import { firebase } from '@/lib/firebase';
import { copyReadyFile } from '@/lib/localFiles';
import { useSession } from './Session';

interface Outbox { items: OutgoingMessage[]; error: string; enqueue: (item: NewOutgoingMessage) => void; retry: (id: string) => void; cancel: (id: string) => void }
const Context = createContext<Outbox>({ items: [], error: '', enqueue: () => { throw Error('Sign in to send a message.'); }, retry: () => {}, cancel: () => {} });
export function OutboxProvider({ children }: PropsWithChildren) {
  const { user } = useSession();
  return user ? <AccountOutbox key={user.uid} uid={user.uid}>{children}</AccountOutbox> : children;
}
function AccountOutbox({ uid, children }: PropsWithChildren<{ uid: string }>) {
  const [error, setError] = useState('');
  const [engine] = useState(() => {
    const key = `ileotaku:outbox:v1:${uid}`;
    const root = new Directory(Paths.document, 'outbox', encodeURIComponent(uid));
    return new OutboxEngine(uid, {
      load: async () => {
        const raw = await AsyncStorage.getItem(key);
        if (!raw) return null;
        // iOS may relocate the document container after an app update.
        const rows = JSON.parse(raw) as OutgoingMessage[];
        return JSON.stringify(rows.map(item => {
          if (!item.attachment || item.senderId !== uid) return item;
          const name = item.attachment.uri.split('/').pop();
          if (!name?.startsWith(item.id + '.')) return item;
          return { ...item, attachment: { ...item.attachment, uri: new File(root, name).uri } };
        }));
      },
      save: rows => AsyncStorage.setItem(key, JSON.stringify(rows)),
      prepare: async item => {
        if (!item.attachment) return item;
        root.create({ intermediates: true, idempotent: true });
        const source = new File(item.attachment.uri);
        const file = new File(root, item.id + (source.extension || '.bin'));
        await copyReadyFile(source, file);
        return { ...item, attachment: { ...item.attachment, uri: file.uri } };
      },
      upload: (item, signal, progress) => uploadMessageAttachment(uid, item.conversationId, item.attachment!, !!item.options.viewSettings, signal, progress),
      send: async item => {
        if (firebase().auth.currentUser?.uid !== uid) throw Error('Your account changed. Sign in to send.');
        // View-once text: the words go to the server first; the message itself carries none.
        if (item.options.privateText) {
          await storePrivateText(item.conversationId, item.id, item.text);
          await sendDM(item.conversationId, uid, '', item.options, item.id);
        } else await sendDM(item.conversationId, uid, item.text, item.options, item.id);
      },
      cleanup: item => {
        if (item.attachment?.uri.startsWith(root.uri.replace(/\/$/, '') + '/')) {
          try { const file = new File(item.attachment.uri); if (file.exists) file.delete(); } catch { /* cleaned again when the user removes app data */ }
        }
      },
    });
  });
  const items = useSyncExternalStore(engine.subscribe, engine.snapshot, engine.snapshot);
  useEffect(() => {
    void engine.start().catch(() => setError('Pending messages couldn’t be restored. Close and reopen the app.'));
    const timer = setInterval(() => { if (AppState.currentState === 'active') void engine.flush(); }, 3000);
    // Scheduled messages that fell due while the phone was away go out as soon as the app opens.
    let released = 0;
    const release = () => {
      if (Date.now() - released < 60_000) return;
      released = Date.now();
      void releaseScheduled().catch(() => {});
    };
    release();
    const state = AppState.addEventListener('change', value => { if (value === 'active') { void engine.flush(); release(); } });
    return () => { clearInterval(timer); state.remove(); engine.stop(); };
  }, [engine]);
  return <Context.Provider value={{ items, error, enqueue: item => engine.enqueue(item), retry: id => engine.retry(id), cancel: id => { void engine.cancel(id); } }}>{children}</Context.Provider>;
}
export function useOutbox() { return useContext(Context); }
