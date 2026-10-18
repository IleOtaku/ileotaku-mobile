import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  documentId,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
} from 'firebase/firestore';
import { firebase } from '@/lib/firebase';
import { subscribeToConversation } from '@/lib/messages';
import { readableError } from '@/lib/policy';
import { messageVisible } from '@/lib/messagePresentation';
import type { Conversation, DMMessage } from '@/shared/webTypes';
import { useClock } from './useClock';
interface State {
  scope: string;
  conversation: Conversation | null;
  history: DMMessage[];
  loading: boolean;
  error: string;
  olderBusy: boolean;
  hasOlder: boolean;
}
const empty = (scope: string): State => ({
  scope,
  conversation: null,
  history: [],
  loading: true,
  error: '',
  olderBusy: false,
  hasOlder: true,
});
const merge = (messages: DMMessage[]) =>
  [...new Map(messages.map((message) => [message.id, message])).values()].sort(
    (a, b) =>
      b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
  );
export function useConversation(id: string, uid: string | undefined) {
  const scope = `${uid}:${id}`,
    now = useClock(),
    [stored, setState] = useState<State>(() => empty(scope));
  const state = stored.scope === scope ? stored : empty(scope);
  useEffect(() => {
    if (!uid || !id) return;
    let alive = true;
    const scoped = (previous: State) =>
      previous.scope === scope ? previous : empty(scope);
    const fail = (error: Error) => {
      if (alive)
        setState((previous) => ({
          ...scoped(previous),
          loading: false,
          error: readableError(error),
        }));
    };
    const detail = onSnapshot(
      doc(firebase().db, 'conversations', id),
      (snap) => {
        if (!alive) return;
        if (
          !snap.exists() ||
          !(snap.data().participants as string[]).includes(uid)
        )
          setState((previous) => ({
            ...scoped(previous),
            conversation: null,
            loading: false,
            error: 'This conversation is no longer available.',
          }));
        else
          setState((previous) => ({
            ...scoped(previous),
            conversation: { ...snap.data(), id: snap.id } as Conversation,
          }));
      },
      fail,
    );
    const messages = subscribeToConversation(
      id,
      (items) => {
        if (alive)
          setState((previous) => {
            const current = scoped(previous);
            return {
              ...current,
              history: merge([...current.history, ...items]),
              loading: false,
            };
          });
      },
      fail,
    );
    return () => {
      alive = false;
      detail();
      messages();
    };
  }, [id, uid, scope]);
  async function older() {
    const oldest = state.history.at(-1);
    if (state.olderBusy || !oldest || !state.hasOlder) return;
    setState((previous) => ({ ...previous, olderBusy: true }));
    try {
      const page = await getDocs(
        query(
          collection(firebase().db, 'conversations', id, 'messages'),
          orderBy('createdAt', 'desc'),
          orderBy(documentId(), 'desc'),
          startAfter(oldest.createdAt, oldest.id),
          limit(50),
        ),
      );
      setState((previous) =>
        previous.scope !== scope
          ? previous
          : {
              ...previous,
              history: merge([
                ...previous.history,
                ...page.docs.map(
                  (row) => ({ ...row.data(), id: row.id }) as DMMessage,
                ),
              ]),
              hasOlder: page.size === 50,
              olderBusy: false,
            },
      );
    } catch (error) {
      setState((previous) =>
        previous.scope !== scope
          ? previous
          : { ...previous, error: readableError(error), olderBusy: false },
      );
    }
  }
  return {
    ...state,
    messages: state.history.filter((message) =>
      messageVisible(message, uid ?? '', now),
    ),
    older,
  };
}
