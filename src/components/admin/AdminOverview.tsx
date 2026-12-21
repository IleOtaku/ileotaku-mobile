import type { ComponentProps } from 'react';
import { Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { collection, getCountFromServer, query, where, type Query } from 'firebase/firestore';
import { useLoad } from '@/hooks/useLoad';
import { api } from '@/lib/api';
import { firebase } from '@/lib/firebase';
import type { adminAccess } from '@/lib/adminAccess';
import { fonts as f, useColors } from '@/lib/theme';
import { MotionPressable } from '@/components/Motion';
import { Label, type } from '@/components/ui';
import { naira } from '@/components/admin/AdminQueues';

export type Section =
  | 'Overview' | 'People' | 'Verification' | 'Reports' | 'Works' | 'Ratings' | 'Animation'
  | 'Appeals' | 'Anti-cheat' | 'Age' | 'Feedback' | 'Diagnostics' | 'Maintenance'
  | 'Finance' | 'Payments' | 'Payouts' | 'Broadcast' | 'Usage';
type Access = ReturnType<typeof adminAccess>;
type Icon = ComponentProps<typeof Ionicons>['name'];
interface SectionInfo { id: Exclude<Section, 'Overview'>; title: string; detail: string; icon: Icon; group: string; allowed: (a: Access) => boolean }

/** Every control-room area, grouped the way staff think about them. Roles mirror the website. */
export const SECTIONS: SectionInfo[] = [
  { id: 'Works', title: 'Works', detail: 'Approve, rate, suspend', icon: 'library-outline', group: 'Content', allowed: a => a.moderation },
  { id: 'Ratings', title: 'Ratings', detail: 'Mature, Explicit, reported', icon: 'eye-off-outline', group: 'Content', allowed: a => a.moderation },
  { id: 'Animation', title: 'Animation', detail: 'Episodes and reports', icon: 'film-outline', group: 'Content', allowed: a => a.moderation },
  { id: 'Reports', title: 'Reports', detail: 'What people flagged', icon: 'flag-outline', group: 'Content', allowed: a => a.moderation || a.community },
  { id: 'People', title: 'People', detail: 'Roles, bans, Platinum', icon: 'people-outline', group: 'People & safety', allowed: a => a.moderation },
  { id: 'Verification', title: 'Verification', detail: 'Creator and publisher badges', icon: 'shield-checkmark-outline', group: 'People & safety', allowed: a => a.moderation },
  { id: 'Appeals', title: 'Appeals', detail: 'Ban and suspension appeals', icon: 'hand-left-outline', group: 'People & safety', allowed: a => a.superAdmin },
  { id: 'Anti-cheat', title: 'Anti-cheat', detail: 'Accounts on hold', icon: 'finger-print-outline', group: 'People & safety', allowed: a => a.moderation },
  { id: 'Age', title: 'Age checks', detail: '18+ ID reviews', icon: 'id-card-outline', group: 'People & safety', allowed: a => a.moderation },
  { id: 'Finance', title: 'Money', detail: 'Cash in, what we owe', icon: 'stats-chart-outline', group: 'Money', allowed: a => a.finance },
  { id: 'Payments', title: 'Payment issues', detail: 'Chargebacks and refunds', icon: 'card-outline', group: 'Money', allowed: a => a.finance },
  { id: 'Payouts', title: 'Payouts', detail: 'Creator payout runs', icon: 'wallet-outline', group: 'Money', allowed: a => a.finance },
  { id: 'Usage', title: 'Usage', detail: 'App vs website people', icon: 'phone-portrait-outline', group: 'Platform', allowed: a => a.moderation },
  { id: 'Feedback', title: 'Feedback', detail: 'What people told us', icon: 'chatbubble-ellipses-outline', group: 'Platform', allowed: a => a.technical },
  { id: 'Diagnostics', title: 'Diagnostics', detail: 'Errors and bug reports', icon: 'pulse-outline', group: 'Platform', allowed: a => a.technical },
  { id: 'Maintenance', title: 'Maintenance', detail: 'Planned downtime', icon: 'construct-outline', group: 'Platform', allowed: a => a.technical },
  { id: 'Broadcast', title: 'Broadcast', detail: 'Announce to everyone', icon: 'megaphone-outline', group: 'Platform', allowed: a => a.superAdmin },
];

export function sectionsFor(access: Access) { return SECTIONS.filter(section => section.allowed(access)); }
export function sectionTitle(id: Section) { return id === 'Overview' ? 'The control room.' : SECTIONS.find(section => section.id === id)?.title ?? id; }

type Counts = Partial<Record<Section, number>>;
interface Pulse { users?: number; creators?: number; platinum?: number; cashThisMonthKobo?: number; owedKobo?: number }

async function count(q: Query) { return (await getCountFromServer(q)).data().count; }

/** Waiting-work counts per section. Each is independent, so one failing query never blanks the rest. */
async function loadOverview(access: Access, signal: AbortSignal): Promise<{ counts: Counts; pulse: Pulse }> {
  const db = firebase().db, col = (name: string) => collection(db, name);
  const jobs: [keyof Counts | keyof Pulse, () => Promise<number>][] = [], pulseExtra: Pulse = {};
  if (access.moderation) jobs.push(
    ['Verification', () => count(query(col('verificationApplications'), where('status', '==', 'pending')))],
    ['Works', () => count(query(col('creatorWorks'), where('status', '==', 'pending')))],
    ['Anti-cheat', () => count(query(col('cheatCases'), where('status', '==', 'open')))],
    ['Age', () => count(query(col('ageRecords'), where('verification.status', '==', 'pending')))],
    ['Ratings', async () => { const r = await api<{ items: unknown[] }>('/api/admin/moderation', undefined, true, signal); return r.items.length; }],
    ['users', () => count(col('users'))],
    ['creators', () => count(query(col('users'), where('isCreator', '==', true)))],
    ['platinum', () => count(query(col('users'), where('isPlatinum', '==', true)))],
  );
  if (access.moderation || access.community) jobs.push(['Reports', () => count(query(col('reports'), where('status', '==', 'pending')))]);
  if (access.superAdmin) jobs.push(['Appeals', () => count(query(col('appeals'), where('status', '==', 'pending')))]);
  if (access.technical) jobs.push(
    ['Feedback', () => count(query(col('betaFeedback'), where('resolved', '==', false)))],
    ['Diagnostics', async () => (await count(query(col('errors'), where('status', '==', 'open')))) + (await count(query(col('bugReports'), where('status', '==', 'open'))))],
    ['Maintenance', () => count(query(col('maintenanceRequests'), where('status', '==', 'pending')))],
  );
  if (access.finance) {
    jobs.push(['Payments', async () => (await api<{ issues: unknown[] }>('/api/admin/payment-issues', undefined, true, signal)).issues.length]);
    jobs.push(['cashThisMonthKobo', async () => {
      const r = await api<{ cash: { thisMonth: { totalKobo: number } }; owed: { availableKobo: number; pendingKobo: number } }>('/api/admin/finance-overview', undefined, true, signal);
      pulseExtra.owedKobo = r.owed.availableKobo + r.owed.pendingKobo;
      return r.cash.thisMonth.totalKobo;
    }]);
  }
  const settled = await Promise.allSettled(jobs.map(([, run]) => run()));
  const counts: Counts = {}, pulse: Pulse = {};
  settled.forEach((result, index) => {
    if (result.status !== 'fulfilled') return;
    const key = jobs[index]?.[0];
    if (!key) return;
    if (key === 'users' || key === 'creators' || key === 'platinum' || key === 'cashThisMonthKobo') pulse[key] = result.value;
    else counts[key as Section] = result.value;
  });
  Object.assign(pulse, pulseExtra);
  return { counts, pulse };
}

export function AdminOverview({ uid, access, open, reloadKey }: { uid: string; access: Access; open: (section: Section) => void; reloadKey: number }) {
  const c = useColors();
  const load = useLoad(signal => loadOverview(access, signal), `${uid}:${access.role}:overview:${reloadKey}`);
  const sections = sectionsFor(access), counts = load.data?.counts ?? {}, pulse = load.data?.pulse ?? {};
  const waiting = sections.reduce((sum, section) => sum + (section.id === 'Diagnostics' ? 0 : counts[section.id] ?? 0), 0);
  const groups = Array.from(new Set(sections.map(section => section.group)));
  const tiles = [
    pulse.users !== undefined && { title: 'Accounts', value: pulse.users.toLocaleString() },
    pulse.creators !== undefined && { title: 'Creators', value: pulse.creators.toLocaleString() },
    pulse.platinum !== undefined && { title: 'Platinum', value: pulse.platinum.toLocaleString() },
    pulse.cashThisMonthKobo !== undefined && { title: 'Paid this month', value: naira(pulse.cashThisMonthKobo) },
    pulse.owedKobo !== undefined && { title: 'Owed to creators', value: naira(pulse.owedKobo) },
  ].filter(Boolean) as { title: string; value: string }[];
  return <>
    <View style={{ borderRadius: 22, borderWidth: 1, borderColor: waiting ? c.gold + '66' : c.border, backgroundColor: c.surface, padding: 18, gap: 6 }}>
      <Text style={type.small}>{load.loading && !load.data ? 'Checking every queue…' : 'Waiting on staff'}</Text>
      <Text style={{ fontFamily: f.title, fontSize: 34, color: waiting ? c.goldLight : c.green }}>{load.data ? waiting.toLocaleString() : '—'}</Text>
      <Text style={type.small}>{load.data ? (waiting ? 'Items across your queues. Start with the gold ones.' : 'Every queue you look after is clear.') : ' '}</Text>
    </View>
    {tiles.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {tiles.map(tile => <View key={tile.title} style={{ flexBasis: '30%', flexGrow: 1, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, padding: 12, gap: 2 }}>
        <Text style={[type.small, { fontSize: 11 }]}>{tile.title}</Text>
        <Text style={{ fontFamily: f.title, fontSize: 17, color: c.text }} numberOfLines={1} adjustsFontSizeToFit>{tile.value}</Text>
      </View>)}
    </View>}
    {groups.map(group => <View key={group} style={{ gap: 10 }}>
      <Label>{group.toUpperCase()}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {sections.filter(section => section.group === group).map(section => {
          const n = counts[section.id], hot = !!n && section.id !== 'Diagnostics';
          return <MotionPressable key={section.id} accessibilityRole="button" accessibilityLabel={`${section.title}${n ? `, ${n} waiting` : ''}. ${section.detail}`} onPress={() => open(section.id)}
            style={{ flexBasis: '47%', flexGrow: 1, minHeight: 96, borderRadius: 18, borderWidth: 1, borderColor: hot ? c.gold + '77' : c.border, backgroundColor: hot ? c.raised : c.surface, padding: 14, gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Ionicons name={section.icon} size={22} color={hot ? c.goldLight : c.muted} />
              {n ? <View style={{ minWidth: 24, height: 22, paddingHorizontal: 7, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: hot ? c.gold : c.border }}>
                <Text style={{ fontFamily: f.semibold, fontSize: 12, color: hot ? c.bg : c.text }}>{n > 999 ? '999+' : n}</Text>
              </View> : null}
            </View>
            <Text style={{ fontFamily: f.title, fontSize: 15, color: c.text }}>{section.title}</Text>
            <Text style={[type.small, { fontSize: 11 }]} numberOfLines={2}>{section.detail}</Text>
          </MotionPressable>;
        })}
      </View>
    </View>)}
  </>;
}
