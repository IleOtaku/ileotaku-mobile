import { useState, type PropsWithChildren } from 'react';
import { Alert, Text, View } from 'react-native';
import { router } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLoad } from '@/hooks/useLoad';
import { api } from '@/lib/api';
import { firebase } from '@/lib/firebase';
import { approveAppeal, denyAppeal, getAppeals, getFeedback, markFeedbackResolved } from '@/lib/admin';
import { readableError, safeMediaUrl } from '@/lib/policy';
import { fonts as f, useColors } from '@/lib/theme';
import { MotionPressable } from '@/components/Motion';
import { Busy, Button, Field, Label, Notice, type } from '@/components/ui';

/* Shared pieces ------------------------------------------------------------------------------ */

export function AdminCard({ children }: PropsWithChildren) {
  const c = useColors();
  return <View style={{ borderRadius: 20, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, padding: 16, gap: 10 }}>{children}</View>;
}

export function Pill({ text, tone = 'muted' }: { text: string; tone?: 'muted' | 'gold' | 'danger' | 'green' }) {
  const c = useColors();
  const color = tone === 'gold' ? c.goldLight : tone === 'danger' ? c.danger : tone === 'green' ? c.green : c.muted;
  return <View style={{ alignSelf: 'flex-start', borderRadius: 999, borderWidth: 1, borderColor: color + '55', backgroundColor: color + '18', paddingHorizontal: 9, paddingVertical: 3 }}>
    <Text style={{ fontFamily: f.semibold, fontSize: 11, color }}>{text}</Text>
  </View>;
}

function Empty({ title, detail }: { title: string; detail: string }) {
  const c = useColors();
  return <View style={{ alignItems: 'center', gap: 8, paddingVertical: 34 }}>
    <Ionicons name="checkmark-done-circle-outline" size={38} color={c.green} />
    <Text style={[type.heading, { fontSize: 17, textAlign: 'center' }]}>{title}</Text>
    <Text style={[type.small, { textAlign: 'center' }]}>{detail}</Text>
  </View>;
}

function Failed({ error, retry }: { error: string; retry: () => void }) {
  return <Notice title="This queue couldn’t load." detail={error} action="Try again" onAction={retry} />;
}

export const naira = (kobo: number | undefined | null) => `₦${Math.round((kobo ?? 0) / 100).toLocaleString()}`;
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const words = (value?: string | null) => (value ?? '').replace(/[_-]+/g, ' ').replace(/^\w/, s => s.toUpperCase());

/** Confirm, run, report. Every staff action asks first; nothing is replayed automatically. */
function useAction(done: () => void) {
  const [busy, setBusy] = useState('');
  function run(key: string, title: string, operation: () => Promise<unknown>, destructive = false) {
    Alert.alert(title, 'This updates the shared IleOtaku service.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Confirm', style: destructive ? 'destructive' : 'default', onPress: () => {
        setBusy(key);
        void operation().then(done).catch(e => Alert.alert('Action failed', readableError(e))).finally(() => setBusy(''));
      } },
    ]);
  }
  return { busy, run };
}

/* Appeals (Super Admin) ---------------------------------------------------------------------- */

export function AppealsQueue({ uid }: { uid: string }) {
  const load = useLoad(() => getAppeals(), `${uid}:appeals`);
  const { busy, run } = useAction(() => void load.reload());
  if (load.error) return <Failed error={load.error} retry={() => void load.reload()} />;
  if (!load.data) return <Busy />;
  const pending = load.data.filter(a => a.status === 'pending'), decided = load.data.filter(a => a.status !== 'pending').slice(0, 15);
  return <>
    <Label>WAITING FOR A DECISION · {pending.length}</Label>
    {!pending.length && <Empty title="No appeals waiting." detail="Banned or suspended people can appeal from the ban screen. New appeals show up here." />}
    {pending.map(appeal => <AdminCard key={appeal.id}>
      <Text style={type.heading}>{appeal.displayName || 'Account'}</Text>
      {!!appeal.banReason && <Text style={type.small}>Banned for: {appeal.banReason}</Text>}
      <Text style={type.body}>{appeal.reason}</Text>
      <Text style={type.small}>Sent {when(appeal.submittedAt)}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button style={{ flex: 1 }} title="Reinstate" loading={busy === appeal.id + 'ok'} disabled={!!busy} onPress={() => run(appeal.id + 'ok', 'Reinstate this account?', () => approveAppeal(appeal.id, appeal.uid, uid))} />
        <Button style={{ flex: 1 }} secondary title="Keep ban" loading={busy === appeal.id + 'no'} disabled={!!busy} onPress={() => run(appeal.id + 'no', 'Deny this appeal?', () => denyAppeal(appeal.id, appeal.uid, uid), true)} />
      </View>
    </AdminCard>)}
    {decided.length > 0 && <Label>RECENTLY DECIDED</Label>}
    {decided.map(appeal => <View key={appeal.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
      <Text style={[type.small, { flex: 1 }]} numberOfLines={1}>{appeal.displayName}</Text>
      <Pill text={appeal.status === 'approved' ? 'Reinstated' : 'Denied'} tone={appeal.status === 'approved' ? 'green' : 'muted'} />
    </View>)}
  </>;
}

/* Feedback ----------------------------------------------------------------------------------- */

export function FeedbackQueue({ uid }: { uid: string }) {
  const load = useLoad(() => getFeedback(), `${uid}:feedback`);
  const { busy, run } = useAction(() => void load.reload());
  const [showResolved, setShowResolved] = useState(false);
  if (load.error) return <Failed error={load.error} retry={() => void load.reload()} />;
  if (!load.data) return <Busy />;
  const open = load.data.filter(item => !item.resolved), rows = showResolved ? load.data.filter(item => item.resolved).slice(0, 40) : open;
  return <>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Button style={{ flex: 1 }} secondary={showResolved} title={`Open · ${open.length}`} onPress={() => setShowResolved(false)} />
      <Button style={{ flex: 1 }} secondary={!showResolved} title="Resolved" onPress={() => setShowResolved(true)} />
    </View>
    {!rows.length && <Empty title={showResolved ? 'Nothing resolved yet.' : 'Inbox zero.'} detail="Feedback people send from the app and the website lands here." />}
    {rows.map(item => <AdminCard key={item.id}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Pill text={words(item.type)} tone={item.type === 'bug' ? 'danger' : 'gold'} />
        <Text style={[type.small, { flex: 1 }]} numberOfLines={1}>{item.page || '/'} · {when(item.createdAt)}</Text>
      </View>
      <Text selectable style={type.body}>{item.description}</Text>
      {!item.resolved && <Button secondary title="Mark resolved" loading={busy === item.id} disabled={!!busy} onPress={() => run(item.id, 'Mark this feedback resolved?', () => markFeedbackResolved(item.id))} />}
    </AdminCard>)}
  </>;
}

/* Content ratings (moderators) --------------------------------------------------------------- */

type Maturity = 'general' | 'mature' | 'explicit';
const MATURITY: Record<Maturity, string> = { general: 'General', mature: 'Mature', explicit: 'Explicit' };
interface RatingItem {
  postId: string;
  needsRating: boolean;
  held: boolean;
  reports: { total: number; reporters: number; reasons: Record<string, number>; details: string[] };
  post: { id: string; uid: string; displayName: string; content: string; mediaType: string; maturity: Maturity; maturityReview: string | null; removedAt: string | null; aiGenerated: boolean; createdAt: string } | null;
}

export function RatingsQueue({ uid }: { uid: string }) {
  const c = useColors();
  const load = useLoad(signal => api<{ items: RatingItem[]; counts: { needsRating: number; reported: number; held: number } }>('/api/admin/moderation', undefined, true, signal), `${uid}:ratings`);
  const { busy, run } = useAction(() => void load.reload());
  const [chosen, setChosen] = useState<Record<string, Maturity>>({}), [notes, setNotes] = useState<Record<string, string>>({});
  if (load.error) return <Failed error={load.error} retry={() => void load.reload()} />;
  if (!load.data) return <Busy />;
  const { items, counts } = load.data;
  function decide(item: RatingItem, action: 'approve' | 'rerate' | 'remove' | 'restore' | 'dismiss', title: string, destructive = false) {
    const note = (notes[item.postId] ?? '').trim();
    if (action === 'remove' && note.length < 3) { Alert.alert('Add a note', 'Write why it’s being removed. The creator sees this.'); return; }
    run(item.postId + action, title, () => api('/api/admin/moderation', { postId: item.postId, action, maturity: chosen[item.postId] ?? item.post?.maturity ?? 'general', note }), destructive);
  }
  return <>
    <Text style={type.small}>Mature and Explicit posts, and posts people reported. Explicit posts stay hidden until you approve them. Nothing here is automated.</Text>
    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
      <Pill text={`${counts.needsRating} need a rating`} tone="gold" />
      <Pill text={`${counts.reported} reported`} tone="danger" />
      <Pill text={`${counts.held} held from For You`} />
    </View>
    {!items.length && <Empty title="Nothing to rate." detail="New Mature or Explicit posts and reported posts appear here." />}
    {items.map(item => {
      const p = item.post, pick = chosen[item.postId] ?? p?.maturity ?? 'general';
      return <AdminCard key={item.postId}>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {p && <Pill text={MATURITY[p.maturity] ?? p.maturity} tone={p.maturity === 'explicit' ? 'danger' : p.maturity === 'mature' ? 'gold' : 'muted'} />}
          {item.reports.total > 0 && <Pill text={`${item.reports.total} report${item.reports.total === 1 ? '' : 's'}`} tone="danger" />}
          {item.held && <Pill text="Held" />}
          {p?.removedAt && <Pill text="Removed" tone="danger" />}
          {p?.aiGenerated && <Pill text="AI" />}
        </View>
        {p ? <>
          <Text style={[type.heading, { fontSize: 15 }]}>{p.displayName || 'Creator'} · {words(p.mediaType)}</Text>
          {!!p.content && <Text style={type.body} numberOfLines={4}>{p.content}</Text>}
          <MotionPressable accessibilityLabel="Open this post" onPress={() => router.push({ pathname: '/moment/[id]', params: { id: p.id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="open-outline" size={15} color={c.goldLight} /><Text style={{ fontFamily: f.semibold, fontSize: 13, color: c.goldLight }}>Open post</Text>
          </MotionPressable>
        </> : <Text style={type.small}>The author deleted this post. Close the reports.</Text>}
        {Object.keys(item.reports.reasons).length > 0 && <Text style={type.small}>Reasons: {Object.entries(item.reports.reasons).map(([r, n]) => `${words(r)} ×${n}`).join(', ')}</Text>}
        {p && !p.removedAt && <View style={{ flexDirection: 'row', gap: 6 }}>
          {(Object.keys(MATURITY) as Maturity[]).map(level => <Button key={level} style={{ flex: 1 }} secondary={pick !== level} title={MATURITY[level]} onPress={() => setChosen(previous => ({ ...previous, [item.postId]: level }))} />)}
        </View>}
        <Field label="Note to the creator" value={notes[item.postId] ?? ''} onChangeText={text => setNotes(previous => ({ ...previous, [item.postId]: text }))} placeholder="Needed to remove a post" maxLength={500} />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {p && !p.removedAt && (pick === p.maturity
            ? <Button style={{ flexGrow: 1 }} title={`Confirm ${MATURITY[p.maturity]}`} disabled={!!busy} onPress={() => decide(item, 'approve', 'Confirm this rating?')} />
            : <Button style={{ flexGrow: 1 }} title={`Re-rate as ${MATURITY[pick]}`} disabled={!!busy} onPress={() => decide(item, 'rerate', `Re-rate as ${MATURITY[pick]}?`)} />)}
          {p && !p.removedAt && <Button style={{ flexGrow: 1 }} secondary title="Remove post" disabled={!!busy} onPress={() => decide(item, 'remove', 'Remove this post?', true)} />}
          {p?.removedAt && <Button style={{ flexGrow: 1 }} secondary title="Restore" disabled={!!busy} onPress={() => decide(item, 'restore', 'Restore this post?')} />}
          {item.reports.total > 0 && <Button style={{ flexGrow: 1 }} secondary title="Dismiss reports" disabled={!!busy} onPress={() => decide(item, 'dismiss', 'Dismiss these reports?')} />}
        </View>
      </AdminCard>;
    })}
  </>;
}

/* Anti-cheat --------------------------------------------------------------------------------- */

interface CheatCase { id: string; uid: string; status: string; displayName?: string; handle?: string; trigger?: string; score?: number; held?: boolean; staff?: boolean; openedAt?: string; signals?: { kind?: string; at?: string; detail?: string }[] }

export function AntiCheatQueue({ uid }: { uid: string }) {
  const load = useLoad(async () => {
    const snap = await getDocs(query(collection(firebase().db, 'cheatCases'), where('status', '==', 'open'), limit(200)));
    return snap.docs.map(row => ({ ...(row.data() as Omit<CheatCase, 'id'>), id: row.id })).sort((a, b) => String(b.openedAt ?? '').localeCompare(String(a.openedAt ?? '')));
  }, `${uid}:cheat`);
  const { busy, run } = useAction(() => void load.reload());
  const [notes, setNotes] = useState<Record<string, string>>({});
  if (load.error) return <Failed error={load.error} retry={() => void load.reload()} />;
  if (!load.data) return <Busy />;
  return <>
    <Text style={type.small}>Accounts the system put on hold for unusual activity. Look at what set it off, then ban, or clear it so they can carry on.</Text>
    {!load.data.length && <Empty title="No open cases." detail="When anti-cheat holds an account, the case shows up here." />}
    {load.data.map(item => <AdminCard key={item.id}>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {item.held && <Pill text="On hold" tone="danger" />}
        {item.staff && <Pill text="Staff" tone="gold" />}
        {typeof item.score === 'number' && <Pill text={`Score ${item.score}`} />}
      </View>
      <Text style={type.heading}>{item.displayName || 'Account'}{item.handle ? ` · @${item.handle}` : ''}</Text>
      <Text style={type.small}>{words(item.trigger) || 'Flagged'} · opened {when(item.openedAt)}</Text>
      {(item.signals ?? []).slice(-5).map((signal, index) => <Text key={index} style={type.small}>• {words(signal.kind)}{signal.detail ? `: ${signal.detail}` : ''}</Text>)}
      <MotionPressable accessibilityLabel="Open profile" onPress={() => router.push({ pathname: '/creator/[uid]', params: { uid: item.uid } })}><Text style={[type.small, { textDecorationLine: 'underline' }]}>Open profile</Text></MotionPressable>
      <Field label="Note" value={notes[item.id] ?? ''} onChangeText={text => setNotes(previous => ({ ...previous, [item.id]: text }))} placeholder="Why you decided this" maxLength={500} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button style={{ flex: 1 }} title="Clear" disabled={!!busy} onPress={() => run(item.id + 'clear', 'Clear this case and lift the hold?', () => api('/api/admin/anticheat', { action: 'clear', caseId: item.id, note: notes[item.id] ?? '' }))} />
        <Button style={{ flex: 1 }} secondary title="Ban" disabled={!!busy} onPress={() => run(item.id + 'ban', 'Ban this account?', () => api('/api/admin/anticheat', { action: 'ban', caseId: item.id, note: notes[item.id] ?? '' }), true)} />
      </View>
    </AdminCard>)}
  </>;
}

/* Age checks --------------------------------------------------------------------------------- */

interface PendingId { uid: string; birthDate?: string; verification?: { submittedAt?: string; displayName?: string; handle?: string } }

export function AgeQueue({ uid }: { uid: string }) {
  const load = useLoad(async () => {
    const snap = await getDocs(query(collection(firebase().db, 'ageRecords'), where('verification.status', '==', 'pending'), limit(200)));
    return snap.docs.map(row => ({ ...(row.data() as Omit<PendingId, 'uid'>), uid: row.id }));
  }, `${uid}:age`);
  const { busy, run } = useAction(() => void load.reload());
  const [notes, setNotes] = useState<Record<string, string>>({}), [viewing, setViewing] = useState('');
  if (load.error) return <Failed error={load.error} retry={() => void load.reload()} />;
  if (!load.data) return <Busy />;
  async function view(target: string) {
    setViewing(target);
    try {
      const result = await api<{ url: string }>('/api/admin/age', { action: 'view', uid: target });
      const url = safeMediaUrl(result.url);
      if (url) await openBrowserAsync(url);
    } catch (e) { Alert.alert('Couldn’t open the ID', readableError(e)); } finally { setViewing(''); }
  }
  return <>
    <Text style={type.small}>ID photos sent for 18+ access. Every view is logged, and the photo is deleted once you decide. Correct a date of birth from the website.</Text>
    {!load.data.length && <Empty title="No IDs waiting." detail="Adult verification requests appear here." />}
    {load.data.map(item => <AdminCard key={item.uid}>
      <Text style={type.heading}>{item.verification?.displayName || 'Account'}{item.verification?.handle ? ` · @${item.verification.handle}` : ''}</Text>
      <Text style={type.small}>Date of birth on file: {item.birthDate || 'none'} · sent {when(item.verification?.submittedAt)}</Text>
      {item.uid === uid ? <Text style={type.small}>This is your own request. Another admin has to review it.</Text> : <>
        <Button secondary title="View ID photo" loading={viewing === item.uid} disabled={!!viewing || !!busy} onPress={() => void view(item.uid)} />
        <Field label="Note" value={notes[item.uid] ?? ''} onChangeText={text => setNotes(previous => ({ ...previous, [item.uid]: text }))} placeholder="Needed to reject, so they can fix it" maxLength={500} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button style={{ flex: 1 }} title="Approve 18+" disabled={!!busy} onPress={() => run(item.uid + 'ok', 'Approve 18+ access?', () => api('/api/admin/age', { action: 'approve', uid: item.uid, note: notes[item.uid] ?? '' }))} />
          <Button style={{ flex: 1 }} secondary title="Reject" disabled={!!busy || !(notes[item.uid] ?? '').trim()} onPress={() => run(item.uid + 'no', 'Reject this ID?', () => api('/api/admin/age', { action: 'reject', uid: item.uid, note: notes[item.uid] ?? '' }), true)} />
        </View>
      </>}
    </AdminCard>)}
  </>;
}

/* Money: overview, payment issues, payouts (read-mostly) ------------------------------------ */

interface FinanceOverview {
  periods: { thisMonth: string; lastMonth: string };
  cash: { thisMonth: { coinsKobo: number; platinumKobo: number; otherKobo: number; totalKobo: number; count: number }; lastMonth: { totalKobo: number; count: number } };
  refunds: { thisMonthKobo: number; lastMonthKobo: number };
  accruedThisMonth: { creatorEarnedKobo: number; giftKobo: number; tipKobo: number; chapterUnlockKobo: number; platinumKobo: number; paidOutKobo: number };
  recognisedThisMonth: { totalKobo: number };
  platformMarginThisMonthKobo: number;
  owed: { availableKobo: number; reservedKobo: number; pendingKobo: number; creatorsOwed: number; creatorsPayable: number };
  coinLiability: { kobo: number; coins: number; wallets: number };
  openRuns: { id: string; status: string; totalKobo: number; creatorCount: number }[];
  payoutsEnabled: boolean;
  minimumPayoutKobo: number;
}

function Stat({ title, value, detail, tone }: { title: string; value: string; detail?: string; tone?: string }) {
  const c = useColors();
  return <View style={{ flexBasis: '47%', flexGrow: 1, borderRadius: 18, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, padding: 14, gap: 4 }}>
    <Text style={type.small}>{title}</Text>
    <Text style={{ fontFamily: f.title, fontSize: 20, color: tone ?? c.text }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    {!!detail && <Text style={[type.small, { fontSize: 11 }]} numberOfLines={2}>{detail}</Text>}
  </View>;
}

export function MoneyOverview({ uid }: { uid: string }) {
  const c = useColors();
  const load = useLoad(signal => api<FinanceOverview>('/api/admin/finance-overview', undefined, true, signal), `${uid}:finance`);
  if (load.error) return <Failed error={load.error} retry={() => void load.reload()} />;
  if (!load.data) return <Busy />;
  const d = load.data;
  return <>
    <Label>CASH IN · {d.periods.thisMonth}</Label>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      <Stat title="Verified payments" value={naira(d.cash.thisMonth.totalKobo)} detail={`${d.cash.thisMonth.count} payments · last month ${naira(d.cash.lastMonth.totalKobo)}`} />
      <Stat title="Refunds" value={naira(d.refunds.thisMonthKobo)} detail={`Last month ${naira(d.refunds.lastMonthKobo)}`} tone={d.refunds.thisMonthKobo ? c.danger : undefined} />
      <Stat title="Revenue recognised" value={naira(d.recognisedThisMonth.totalKobo)} detail="Coins count when spent, Platinum by the month it covers" />
      <Stat title="Platform margin" value={naira(d.platformMarginThisMonthKobo)} detail="Recognised − refunds − creator earnings" tone={d.platformMarginThisMonthKobo < 0 ? c.danger : c.green} />
    </View>
    <Label>WHAT WE OWE</Label>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      <Stat title="Creators: payable now" value={naira(d.owed.availableKobo)} detail={`${d.owed.creatorsPayable} at or above ${naira(d.minimumPayoutKobo)}`} />
      <Stat title="Creators: on 31-day hold" value={naira(d.owed.pendingKobo)} detail={`Reserved in a run ${naira(d.owed.reservedKobo)}`} />
      <Stat title="Creator earnings this month" value={naira(d.accruedThisMonth.creatorEarnedKobo)} detail={`Gifts ${naira(d.accruedThisMonth.giftKobo)} · unlocks ${naira(d.accruedThisMonth.chapterUnlockKobo)}`} />
      <Stat title="Unspent coins" value={naira(d.coinLiability.kobo)} detail={`${d.coinLiability.coins.toLocaleString()} coins in ${d.coinLiability.wallets} wallet${d.coinLiability.wallets === 1 ? "" : "s"}`} />
    </View>
    <Text style={type.small}>Every figure is worked out on the server from verified payment records.</Text>
  </>;
}

interface Issue { kind: 'dispute' | 'refund'; id: string; reference: string; amountKobo: number; state: string; dueAt: string | null; at: string | null; needsReconciling: boolean; buyer: { displayName: string; handle: string | null; coinsFrozen: boolean } | null }

export function PaymentIssues({ uid }: { uid: string }) {
  const c = useColors();
  const load = useLoad(signal => api<{ issues: Issue[]; payments: unknown[] }>('/api/admin/payment-issues', undefined, true, signal), `${uid}:payments`);
  const { busy, run } = useAction(() => void load.reload());
  if (load.error) return <Failed error={load.error} retry={() => void load.reload()} />;
  if (!load.data) return <Busy />;
  return <>
    <Text style={type.small}>Disputes and refunds from Paystack. Refunding and reconciling stay on the website, where you can see the full payment.</Text>
    <Button secondary title="Check Paystack for updates" loading={busy === 'sync'} disabled={!!busy} onPress={() => run('sync', 'Check Paystack now?', () => api('/api/admin/payment-issues', { action: 'sync' }))} />
    {!load.data.issues.length && <Empty title="No open payment issues." detail="Chargebacks and refunds appear here as soon as Paystack reports them." />}
    {load.data.issues.map(issue => <AdminCard key={issue.kind + issue.id}>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        <Pill text={issue.kind === 'dispute' ? 'Chargeback' : 'Refund'} tone={issue.kind === 'dispute' ? 'danger' : 'gold'} />
        <Pill text={words(issue.state)} />
        {issue.needsReconciling && <Pill text="Needs reconciling" tone="danger" />}
        {issue.buyer?.coinsFrozen && <Pill text="Coins frozen" />}
      </View>
      <Text style={{ fontFamily: f.title, fontSize: 20, color: c.text }}>{naira(issue.amountKobo)}</Text>
      <Text style={type.small}>{issue.buyer ? `${issue.buyer.displayName}${issue.buyer.handle ? ` · @${issue.buyer.handle}` : ''}` : 'Unknown buyer'}</Text>
      <Text selectable style={type.small}>Ref {issue.reference || '—'}{issue.dueAt ? ` · respond by ${when(issue.dueAt)}` : ''}</Text>
    </AdminCard>)}
  </>;
}

interface PayoutRunRow { id: string; status: string; preparedByName?: string; preparedAt: string; approvedByName?: string; approvedAt?: string; totalKobo: number; creatorCount: number; held?: unknown[]; belowMinimumCount?: number; lastError?: string }

type SwitchInfo = { enabled: boolean; forcedOff: boolean; switchOn: boolean; updatedAt?: string | null; updatedByName?: string | null; note?: string | null; confirmPhrase: string; history: { id: string; enabled: boolean; byName?: string | null; at: string; note?: string | null }[] };

/** The payout switch. Anyone in finance sees it; only a Super Admin can change it. */
function PayoutSwitch({ uid, superAdmin, changed }: { uid: string; superAdmin: boolean; changed: () => void }) {
  const c = useColors();
  const load = useLoad(signal => api<SwitchInfo>('/api/admin/payout-switch', undefined, true, signal), `${uid}:payout-switch`);
  const [opening, setOpening] = useState(false), [note, setNote] = useState(''), [phrase, setPhrase] = useState(''), [busy, setBusy] = useState(false);
  if (load.error) return <Failed error={load.error} retry={() => void load.reload()} />;
  if (!load.data) return <Busy />;
  const info = load.data;
  const save = (enabled: boolean) => {
    setBusy(true);
    void api('/api/admin/payout-switch', enabled ? { enabled, note: note.trim(), confirm: phrase.trim() } : { enabled })
      .then(() => { setOpening(false); setNote(''); setPhrase(''); changed(); return load.reload(); })
      .catch(e => Alert.alert(enabled ? 'Payouts weren’t switched on' : 'Payouts weren’t switched off', readableError(e)))
      .finally(() => setBusy(false));
  };
  const switchOff = () => Alert.alert('Switch payouts off?', 'Nothing more can be sent to creators until a Super Admin switches payouts back on. Earnings keep adding up.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Switch off', style: 'destructive', onPress: () => save(false) },
  ]);
  const ready = note.trim().length >= 5 && phrase.trim() === info.confirmPhrase;
  return <AdminCard>
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
      <Ionicons name={info.enabled ? 'checkmark-circle' : 'pause-circle'} size={26} color={info.enabled ? c.green : c.goldLight} />
      <Text style={[type.heading, { flex: 1 }]}>{info.enabled ? 'Payouts are switched on.' : 'Payouts are switched off.'}</Text>
      <Pill text={info.enabled ? 'ON' : 'OFF'} tone={info.enabled ? 'green' : 'gold'} />
    </View>
    {!!info.updatedAt && <Text style={type.small}>Last changed by {info.updatedByName || 'a Super Admin'} {when(info.updatedAt)}{info.note ? ` · “${info.note}”` : ''}</Text>}
    {info.forcedOff && <Text style={[type.small, { color: c.danger }]}>The server’s emergency override is holding payouts off. It has to be removed on the host before this switch can turn them on.</Text>}
    <Text style={type.small}>While payouts are off, nothing is sent to creators. Earnings keep adding up and runs can still be prepared and reviewed.</Text>
    {superAdmin && (info.switchOn
      ? <Button secondary title="Switch payouts off now" loading={busy} onPress={switchOff} />
      : opening
        ? <View style={{ gap: 12 }}>
            <Field label="Why are you switching payouts on?" placeholder="e.g. December creator payouts" value={note} onChangeText={setNote} maxLength={300} />
            <Field label={`Type ${info.confirmPhrase} to confirm`} autoCapitalize="characters" autoCorrect={false} value={phrase} onChangeText={setPhrase} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button secondary style={{ flex: 1 }} title="Cancel" disabled={busy} onPress={() => { setOpening(false); setNote(''); setPhrase(''); }} />
              <Button style={{ flex: 1 }} title="Switch on" loading={busy} disabled={!ready || info.forcedOff} onPress={() => save(true)} />
            </View>
          </View>
        : <Button title="Switch payouts on…" disabled={info.forcedOff} onPress={() => setOpening(true)} />)}
    {!superAdmin && <Text style={type.small}>Only a Super Admin can change this.</Text>}
    {info.history.length > 1 && <View style={{ gap: 4 }}>
      <Label>RECENT CHANGES</Label>
      {info.history.slice(0, 5).map(item => <Text key={item.id} style={type.small}>{item.enabled ? 'On' : 'Off'} · {item.byName || 'Super Admin'} · {when(item.at)}{item.note ? ` · “${item.note}”` : ''}</Text>)}
    </View>}
  </AdminCard>;
}

export function PayoutsView({ uid, superAdmin }: { uid: string; superAdmin: boolean }) {
  const c = useColors();
  const load = useLoad(signal => api<{ runs: PayoutRunRow[]; payoutsEnabled: boolean; minimumPayoutKobo: number }>('/api/admin/payout-runs', undefined, true, signal), `${uid}:payouts`);
  if (load.error) return <Failed error={load.error} retry={() => void load.reload()} />;
  if (!load.data) return <Busy />;
  const { runs, minimumPayoutKobo } = load.data;
  return <>
    <PayoutSwitch uid={uid} superAdmin={superAdmin} changed={() => void load.reload()} />
    <Text style={[type.small, { color: c.muted }]}>Creators with at least {naira(minimumPayoutKobo)} cleared, a verified bank account and no hold are included. One person prepares a run and a different Super Admin sends it on the website. Nothing pays out on a schedule.</Text>
    <Label>RECENT RUNS · {runs.length}</Label>
    {!runs.length && <Empty title="No payout runs yet." detail="Runs you prepare on the website show up here with their status." />}
    {runs.map(item => <AdminCard key={item.id}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontFamily: f.title, fontSize: 20, color: c.text }}>{naira(item.totalKobo)}</Text>
        <Pill text={words(item.status)} tone={item.status === 'completed' ? 'green' : item.status === 'failed' || item.status === 'rejected' ? 'danger' : 'gold'} />
      </View>
      <Text style={type.small}>{item.creatorCount} creator{item.creatorCount === 1 ? '' : 's'} · prepared by {item.preparedByName || 'staff'} {when(item.preparedAt)}</Text>
      {!!item.approvedByName && <Text style={type.small}>Approved by {item.approvedByName} {when(item.approvedAt)}</Text>}
      {!!item.lastError && <Text style={[type.small, { color: c.danger }]}>{item.lastError}</Text>}
    </AdminCard>)}
  </>;
}
