import type { Conversation, DMMessage } from '@/shared/webTypes';
import type { MessageAttachment } from './messageMedia';
import type { SendDMOptions } from './messages';

export interface OutgoingMessage {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  createdAt: string;
  options: SendDMOptions;
  attachment?: MessageAttachment;
  uploaded?: boolean;
  status: 'saving' | 'queued' | 'sending' | 'waiting' | 'failed';
  progress?: number;
  error?: string;
  attempts: number;
  nextAttempt?: number;
}
export type NewOutgoingMessage = Omit<OutgoingMessage, 'status' | 'attempts'>;
export interface OutboxAdapter {
  load: () => Promise<string | null>;
  save: (items: OutgoingMessage[]) => Promise<void>;
  prepare: (item: OutgoingMessage) => Promise<OutgoingMessage>;
  upload: (item: OutgoingMessage, signal: AbortSignal, progress: (value: number) => void) => Promise<SendDMOptions>;
  send: (item: OutgoingMessage) => Promise<void>;
  cleanup: (item: OutgoingMessage) => void;
  now?: () => number;
}
export function retryableSend(error: unknown) {
  const e = error as { code?: string; status?: number; message?: string; name?: string };
  return e.status === 408 || e.status === 429 || (e.status ?? 0) >= 500 ||
    ['unavailable', 'deadline-exceeded', 'aborted', 'internal', 'resource-exhausted'].includes((e.code ?? '').replace('firestore/', '')) ||
    e.name === 'AbortError' || /network|offline|internet|timed? out|connection|failed to fetch/i.test(e.message ?? '');
}

/** Persists before sending; stable ids make reconnects and ambiguous acknowledgements safe. */
export class OutboxEngine {
  private items: OutgoingMessage[] = [];
  private listeners = new Set<() => void>();
  private disk: Promise<void> = Promise.resolve();
  private ready = false;
  private workers = new Map<string, AbortController>();
  private stopped = false;
  constructor(readonly uid: string, private adapter: OutboxAdapter) {}
  snapshot = () => this.items;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private emit() { for (const listener of this.listeners) listener(); }
  private patch(id: string, patch: Partial<OutgoingMessage>) {
    this.items = this.items.map(item => item.id === id ? { ...item, ...patch } : item); this.emit();
  }
  private persist() {
    const snapshot = this.items;
    const write = this.disk.catch(() => {}).then(() => this.adapter.save(snapshot));
    this.disk = write;
    return write;
  }
  async start() {
    this.stopped = false;
    if (this.ready) { void this.flush(); return; }
    try {
      const raw = await this.adapter.load();
      const stored: unknown = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(stored)) throw Error('Your pending messages could not be read.');
      const valid = stored.filter((item): item is OutgoingMessage => !!item && item.senderId === this.uid && typeof item.id === 'string' && /^[\w-]{1,100}$/.test(item.id) && typeof item.conversationId === 'string' && typeof item.text === 'string' && !!item.options);
      const current = new Set(this.items.map(item => item.id));
      this.items = [...valid.filter(item => !current.has(item.id)).map(item => ({ ...item, status: item.status === 'failed' ? 'failed' as const : 'queued' as const })), ...this.items];
      this.ready = true; this.emit();
      await this.persist();
      void this.flush();
    } catch (error) {
      this.items = this.items.map(item => ({ ...item, status: 'failed', error: 'Couldn’t restore pending messages. Reopen the app before sending.' })); this.emit();
      throw error;
    }
  }
  enqueue(input: NewOutgoingMessage) {
    if (input.senderId !== this.uid || this.stopped) throw Error('Your account changed. Reopen this conversation.');
    if (!this.ready) throw Error('Restoring pending messages. Try again in a moment.');
    if (this.items.some(item => item.id === input.id)) return;
    this.items = [...this.items, { ...input, status: 'saving', attempts: 0 }]; this.emit();
    void this.stage(input.id);
  }
  private async stage(id: string) {
    let preparing = true;
    try {
      const item = this.items.find(row => row.id === id);
      if (!item) return;
      const prepared = await this.adapter.prepare(item);
      if (!this.items.some(row => row.id === id)) { this.adapter.cleanup(prepared); return; }
      this.patch(id, { ...prepared, status: 'saving' });
      preparing = false;
      await this.persist();
      // The durable saving row is restored as queued after a restart; no second disk round trip.
      this.patch(id, { status: 'queued', error: undefined });
      void this.flush();
    } catch (error) {
      this.patch(id, { status: 'failed', error: preparing && error instanceof Error ? error.message : 'Couldn’t save this message on your phone. Free some space, then retry.' });
    }
  }
  retry(id: string) {
    const item = this.items.find(row => row.id === id);
    if (!item || item.status === 'sending' || item.status === 'saving') return;
    this.patch(id, { status: 'saving', error: undefined, nextAttempt: 0 });
    void this.stage(id);
  }
  async cancel(id: string) {
    const item = this.items.find(row => row.id === id);
    // A server commit may already be in flight. Never claim it was cancelled.
    if (!item || item.status === 'sending') return;
    const previous = this.items;
    this.items = this.items.filter(row => row.id !== id); this.emit();
    try { await this.persist(); this.adapter.cleanup(item); void this.flush(); }
    catch { this.items = [...this.items, ...previous.filter(row => row.id === id)]; this.emit(); }
  }
  async flush() {
    if (!this.ready || this.stopped) return;
    const tasks: Promise<void>[] = [];
    const seen = new Set<string>();
    for (const item of this.items) {
      if (this.workers.size >= 3) break;
      if (seen.has(item.conversationId) || this.workers.has(item.conversationId)) continue;
      seen.add(item.conversationId);
      if (!this.sendable(item)) continue;
      const controller = new AbortController();
      this.workers.set(item.conversationId, controller);
      tasks.push(this.sendConversation(item.conversationId, controller).finally(() => {
        this.workers.delete(item.conversationId);
        if (!this.stopped) void this.flush();
      }));
    }
    await Promise.all(tasks);
  }
  private sendable(item: OutgoingMessage) {
    return (item.status === 'queued' || item.status === 'waiting') && (item.nextAttempt ?? 0) <= (this.adapter.now?.() ?? Date.now());
  }
  private async sendConversation(conversationId: string, controller: AbortController) {
    while (!this.stopped) {
      const item = this.items.find(row => row.conversationId === conversationId);
      if (!item || !this.sendable(item)) return;
      this.patch(item.id, { status: 'sending', error: undefined, attempts: item.attempts + 1 });
      try {
        let outgoing = this.items.find(row => row.id === item.id)!;
        if (outgoing.attachment && !outgoing.uploaded) {
          const options = await this.adapter.upload(outgoing, controller.signal, progress => this.patch(item.id, { progress }));
          if (this.stopped) return;
          this.patch(item.id, { options: { ...outgoing.options, ...options, ...(outgoing.options.viewSettings ? { viewSettings: outgoing.options.viewSettings } : {}) }, uploaded: true });
          await this.persist();
          outgoing = this.items.find(row => row.id === item.id)!;
        }
        if (this.stopped) return;
        await this.adapter.send(outgoing);
        if (this.stopped) return;
        this.items = this.items.filter(row => row.id !== item.id); this.emit();
        await this.persist();
        this.adapter.cleanup(outgoing);
      } catch (error) {
        if (this.stopped) return;
        const waiting = retryableSend(error);
        this.patch(item.id, { status: waiting ? 'waiting' : 'failed', error: waiting ? 'Waiting for a connection. We’ll retry automatically.' : (error instanceof Error ? error.message : 'Couldn’t send. Tap to retry.'), nextAttempt: (this.adapter.now?.() ?? Date.now()) + Math.min(60000, 2000 * 2 ** Math.min(item.attempts, 5)) });
        await this.persist().catch(() => {});
        return;
      }
    }
  }
  stop() { this.stopped = true; for (const controller of this.workers.values()) controller.abort(); }
}
export function pendingMessage(item: OutgoingMessage): DMMessage {
  return { id: item.id, conversationId: item.conversationId, senderId: item.senderId, text: item.text, createdAt: item.createdAt, ...item.options };
}
export function mergeOutgoing(messages: DMMessage[], pending: OutgoingMessage[]) {
  const map = new Map(pending.map(item => [item.id, pendingMessage(item)]));
  messages.forEach(message => map.set(message.id, message));
  return [...map.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
}

/** Surface queued messages in the inbox without manufacturing delivery receipts. */
export function inboxWithPending(chats: Conversation[], pending: OutgoingMessage[]): (Conversation & { pending?: boolean })[] {
  const latest = new Map<string, OutgoingMessage>();
  for (const item of pending) {
    const old = latest.get(item.conversationId);
    if (!old || item.createdAt >= old.createdAt) latest.set(item.conversationId, item);
  }
  return chats.map(chat => {
    const item = latest.get(chat.id);
    if (!item || item.createdAt < chat.lastMessageAt) return chat;
    const preview = item.text || item.attachment?.name || item.options.mediaFileName || item.options.mediaType || 'Attachment';
    return { ...chat, pending: true, lastMessage: `${item.status === 'failed' ? 'Not sent' : 'Sending'} · ${preview}`, lastMessageAt: item.createdAt, lastSenderId: item.senderId, lastMessageSeenBy: [] };
  }).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
}
