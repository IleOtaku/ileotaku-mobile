import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { Easing, FadeInDown, FadeInUp, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { useExperience } from '@/providers/Experience';
import { useColors, fonts as f } from '@/lib/theme';
import { Button, Field, Label, Notice, type } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';
import { NativeSheet } from '@/components/NativeSheet';
import {
  CREATOR_SHARE_BPS, ENTRY_LABEL, banks as loadBanks, cleanAccountNumber, filterBanks, formatKobo, maskAccount, myEarnings,
  myPayoutDetails, payoutProgress, periodLabel, recentPeriods, saveBankAccount, verifyAccount, type Bank, type MyEarnings, type PayoutDetails,
} from '@/lib/payouts';

const pct = (bps: number) => `${Math.round(bps / 100)}%`;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** A coin that spins on its edge in 3D above the balance. */
function SpinningCoin({ size = 66 }: { size?: number }) {
  const { reducedMotion } = useExperience(), spin = useSharedValue(0), bob = useSharedValue(0);
  useEffect(() => {
    if (reducedMotion) return;
    spin.value = withRepeat(withTiming(360, { duration: 3200, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.System }), -1);
    bob.value = withRepeat(withSequence(withTiming(-6, { duration: 1600 }), withTiming(0, { duration: 1600 })), -1);
  }, [bob, reducedMotion, spin]);
  const style = useAnimatedStyle(() => ({ transform: [{ perspective: 600 }, { translateY: bob.value }, { rotateY: `${spin.value}deg` }] }));
  return <Animated.View style={[{ width: size, height: size }, style]}>
    <LinearGradient colors={['#fff1b8', '#d4a843', '#8a6516']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#f6dc8a' }}>
      <Text style={{ fontFamily: f.title, fontSize: size * 0.42, color: '#3d2a05' }}>₦</Text>
    </LinearGradient>
  </Animated.View>;
}

function Stat({ label, value, hint, delay }: { label: string; value: string; hint?: string; delay: number }) {
  const c = useColors();
  return <Animated.View entering={FadeInDown.delay(delay).springify().damping(16).reduceMotion(ReduceMotion.System)} style={{ flexBasis: '47%', flexGrow: 1, padding: 15, borderRadius: 18, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, gap: 5 }}>
    <Text style={[type.small, { fontSize: 11 }]}>{label}</Text>
    <Text style={{ fontFamily: f.title, fontSize: 19, color: c.text }}>{value}</Text>
    {hint ? <Text style={[type.small, { fontSize: 10 }]}>{hint}</Text> : null}
  </Animated.View>;
}

/** One bar of the month's breakdown, growing from zero. */
function SourceBar({ label, kobo, max, color, delay }: { label: string; kobo: number; max: number; color: string; delay: number }) {
  const c = useColors(), grow = useSharedValue(0), share = max > 0 ? Math.max(kobo > 0 ? 0.04 : 0, kobo / max) : 0;
  useEffect(() => { grow.value = withDelay(delay, withTiming(share, { duration: 900, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System })); }, [delay, grow, share]);
  const style = useAnimatedStyle(() => ({ width: `${grow.value * 100}%` }));
  return <View style={{ gap: 6 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={[type.small, { color: c.text }]}>{label}</Text><Text style={{ fontFamily: f.semibold, fontSize: 12, color: c.text }}>{formatKobo(kobo)}</Text></View>
    <View style={{ height: 8, borderRadius: 4, backgroundColor: c.raised, overflow: 'hidden' }}><Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: color }, style]} /></View>
  </View>;
}

function BankPicker({ list, close, pick }: { list: Bank[]; close: () => void; pick: (b: Bank) => void }) {
  const c = useColors(), [query, setQuery] = useState(''), shown = useMemo(() => filterBanks(list, query), [list, query]);
  return <NativeSheet title="Choose your bank" close={close} scroll={false}>
    <TextInput autoFocus value={query} onChangeText={setQuery} placeholder="Search banks…" placeholderTextColor={c.dim} accessibilityLabel="Search banks" style={{ color: c.text, fontFamily: f.body, fontSize: 15, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 14, backgroundColor: c.surface, marginBottom: 10 }} />
    <FlatList style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled" data={shown} keyExtractor={b => b.code}
      ListEmptyComponent={<Text style={[type.small, { padding: 12 }]}>No bank matches “{query}”.</Text>}
      renderItem={({ item }) => <MotionPressable accessibilityRole="button" onPress={() => pick(item)} style={{ paddingVertical: 14, borderBottomWidth: 1, borderColor: c.border }}><Text style={{ color: c.text, fontFamily: f.body, fontSize: 14 }}>{item.name}</Text></MotionPressable>} />
  </NativeSheet>;
}

function BankAccount({ uid }: { uid: string }) {
  const c = useColors();
  const [saved, setSaved] = useState<PayoutDetails | null | undefined>(undefined), [editing, setEditing] = useState(false);
  const [list, setList] = useState<Bank[] | null>(null), [listError, setListError] = useState(false), [picking, setPicking] = useState(false);
  const [bank, setBank] = useState<Bank | null>(null), [account, setAccount] = useState('');
  const [verified, setVerified] = useState<{ key: string; name: string } | null>(null), [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false), [saving, setSaving] = useState(false);
  useEffect(() => { let live = true; myPayoutDetails(uid).then(d => { if (live) setSaved(d); }).catch(() => { if (live) setSaved(null); }); return () => { live = false; }; }, [uid]);
  const showForm = editing || saved === null;
  useEffect(() => {
    if (!showForm || list) return;
    let live = true;
    loadBanks().then(b => { if (live) setList(b); }).catch(() => { if (live) setListError(true); });
    return () => { live = false; };
  }, [list, showForm]);
  const key = `${bank?.code ?? ''}:${account}`, isVerified = verified?.key === key;
  const verify = async () => {
    if (!bank || account.length !== 10) return;
    setVerifying(true); setError(null); setVerified(null);
    try { setVerified({ key, name: await verifyAccount(account, bank.code) }); }
    catch (e) { setError(e instanceof Error ? e.message : 'Couldn’t verify this account.'); }
    finally { setVerifying(false); }
  };
  const save = async () => {
    if (!bank || !verified || !isVerified) return;
    setSaving(true);
    try {
      await saveBankAccount(uid, bank, account, verified.name);
      Alert.alert(saved ? 'Bank account changed' : 'You’re set up for payouts', saved ? 'For your security, payouts pause for 72 hours.' : 'Payouts go to this account once your balance reaches the minimum.');
      setSaved(await myPayoutDetails(uid)); setEditing(false); setBank(null); setAccount(''); setVerified(null);
    } catch (e) { Alert.alert('Couldn’t save your bank account', e instanceof Error ? e.message : 'Try again.'); }
    finally { setSaving(false); }
  };
  return <View style={{ gap: 14, padding: 18, borderRadius: 22, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Ionicons name="lock-closed" size={15} color={c.gold} /><Text style={type.heading}>Bank account</Text></View>
    {saved === undefined ? <ActivityIndicator color={c.gold} /> : null}
    {saved && !editing ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: c.raised }}>
      <Ionicons name="checkmark-circle" size={22} color={c.green} />
      <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontFamily: f.semibold, color: c.text, fontSize: 14 }}>{saved.accountName}</Text><Text style={type.small}>{saved.bankName} · {maskAccount(saved.accountNumber)}</Text></View>
      <MotionPressable accessibilityRole="button" onPress={() => setEditing(true)}><Text style={{ color: c.gold, fontFamily: f.semibold, fontSize: 12 }}>Change</Text></MotionPressable>
    </View> : null}
    {showForm && saved !== undefined ? <View style={{ gap: 12 }}>
      {listError ? <Text style={[type.small, { color: c.danger }]}>Couldn’t load the list of banks. Close this screen and try again.</Text> : <MotionPressable accessibilityRole="button" accessibilityLabel="Choose your bank" disabled={!list || saving} onPress={() => setPicking(true)} style={{ minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 15, backgroundColor: c.bg, flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ flex: 1, color: bank ? c.text : c.dim, fontFamily: f.body, fontSize: 15 }}>{bank?.name ?? (list ? 'Select your bank' : 'Loading banks…')}</Text><Ionicons name="chevron-down" size={16} color={c.dim} />
      </MotionPressable>}
      <Field label="Account number" value={account} onChangeText={v => { setAccount(cleanAccountNumber(v)); setError(null); }} keyboardType="number-pad" maxLength={10} placeholder="10-digit NUBAN" autoComplete="off" />
      {isVerified ? <Animated.View entering={FadeInUp.springify()} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Ionicons name="checkmark-circle" size={18} color={c.green} /><Text style={{ color: c.green, fontFamily: f.semibold, fontSize: 14 }}>{verified?.name.toUpperCase()}</Text></Animated.View> : null}
      {error ? <Text style={[type.small, { color: c.danger }]}>{error}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button secondary style={{ flex: 1 }} title="Verify" loading={verifying} disabled={!bank || account.length !== 10} onPress={() => { void verify(); }} />
        <Button style={{ flex: 1 }} title="Save" loading={saving} disabled={!isVerified} onPress={() => { void save(); }} />
      </View>
      {saved ? <Button secondary title="Cancel" onPress={() => { setEditing(false); setError(null); }} /> : null}
    </View> : null}
    <Text style={[type.small, { fontSize: 11 }]}>We check the account name with your bank before saving. Your details are only used for payouts.</Text>
    {picking && list ? <BankPicker list={list} close={() => setPicking(false)} pick={b => { setBank(b); setVerified(null); setPicking(false); }} /> : null}
  </View>;
}

/** Creator earnings: live balance from the server ledger, this month by source, payout progress,
 * the bank account payouts go to, and every recent ledger entry. */
export default function Earnings() {
  const c = useColors(), { user, profile } = useSession();
  const periods = useMemo(() => recentPeriods(6), []);
  const [period, setPeriod] = useState(periods[0] ?? ''), [data, setData] = useState<MyEarnings | null | undefined>(undefined);
  const uid = user?.uid;
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    let live = true;
    const load = () => myEarnings(period === periods[0] ? undefined : period).then(d => { if (live) setData(d); }).catch(() => { if (live) setData(prev => prev ?? null); });
    void load();
    const timer = setInterval(load, 60_000);
    return () => { live = false; clearInterval(timer); };
  }, [period, periods, uid]));
  if (!user || !profile) return <Notice title="Sign in to see your earnings." action="Step inside" onAction={() => router.push('/auth')} />;
  const balance = data?.balance, minimum = data?.minimumPayoutKobo ?? 100_000, progress = payoutProgress(balance?.availableKobo ?? 0, minimum);
  const s = data?.summary;
  const sources = s ? [
    { label: `Chapter unlocks · ${pct(CREATOR_SHARE_BPS.chapterUnlock)}`, kobo: s.chapterUnlockKobo, color: c.gold },
    { label: `Tips · ${pct(CREATOR_SHARE_BPS.tip)}`, kobo: s.tipKobo, color: '#f08a5d' },
    { label: `Gifts · ${pct(CREATOR_SHARE_BPS.gift)}`, kobo: s.giftKobo ?? 0, color: '#e05a8a' },
    { label: `Sticker sales · ${pct(CREATOR_SHARE_BPS.stickerSale)}`, kobo: s.stickerKobo ?? 0, color: '#7fb0ff' },
    { label: `Flair packs · ${pct(CREATOR_SHARE_BPS.flairPackSale)}`, kobo: s.packKobo ?? 0, color: '#b48cff' },
    { label: 'Platinum', kobo: s.platinumKobo, color: '#cfe3f0' },
  ] : [];
  const max = Math.max(0, ...sources.map(x => x.kobo));
  return <ScrollView contentContainerStyle={{ padding: 22, gap: 20, paddingBottom: 90 }}>
    <Reveal><Label>CREATOR EARNINGS</Label></Reveal>
    <LinearGradient colors={['#2a1d06', '#151008']} style={{ borderRadius: 26, padding: 22, borderWidth: 1, borderColor: '#5c4310', alignItems: 'center', gap: 10, overflow: 'hidden' }}>
      <SpinningCoin />
      <Text style={[type.small, { color: '#e8d6a6' }]}>Available to pay out</Text>
      {data === undefined ? <ActivityIndicator color={c.gold} /> : <Animated.Text entering={FadeInUp.springify().damping(14)} style={{ fontFamily: f.title, fontSize: 38, color: '#ffd76a' }}>{balance ? formatKobo(balance.availableKobo) : '—'}</Animated.Text>}
      <View style={{ alignSelf: 'stretch', gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={[type.small, { color: '#e8d6a6', fontSize: 11 }]}>Towards the {formatKobo(minimum)} minimum</Text><Text style={[type.small, { color: '#ffd76a', fontSize: 11 }]}>{progress}%</Text></View>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: '#ffffff18', overflow: 'hidden' }}><View style={{ height: 8, width: `${progress}%`, backgroundColor: '#ffd76a', borderRadius: 4 }} /></View>
      </View>
    </LinearGradient>
    {data === null ? <Text style={[type.body, { color: c.danger }]}>Couldn’t load your earnings. Pull back in a moment to try again.</Text> : null}
    {data && !data.payoutsEnabled ? <View style={{ padding: 14, borderRadius: 16, backgroundColor: c.raised, flexDirection: 'row', gap: 10 }}><Ionicons name="time-outline" size={18} color={c.gold} /><Text style={[type.small, { flex: 1 }]}>Payouts aren’t switched on yet. Everything you earn is recorded and kept for you, and will be paid once they are.</Text></View> : null}
    {data?.payoutHold ? <View style={{ padding: 14, borderRadius: 16, borderWidth: 1, borderColor: c.danger, backgroundColor: `${c.danger}14`, flexDirection: 'row', gap: 10 }}><Ionicons name="warning-outline" size={18} color={c.danger} /><Text style={[type.small, { flex: 1, color: c.text }]}>Payouts paused: {data.payoutHold}. Your earnings keep adding up and nothing is lost.</Text></View> : null}
    {balance && data ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      <Stat delay={0} label="Pending" value={formatKobo(balance.pendingKobo ?? 0)} hint={(balance.pendingKobo ?? 0) > 0 && data.nextAvailableAt ? `Next available ${new Date(data.nextAvailableAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : `Earnings wait ${data.holdDays} days for refunds`} />
      <Stat delay={70} label="In a payout now" value={formatKobo(balance.reservedKobo)} hint={balance.reservedKobo > 0 ? 'Awaiting transfer' : 'Nothing in transit'} />
      <Stat delay={140} label="Lifetime earned" value={formatKobo(balance.lifetimeEarnedKobo)} />
      <Stat delay={210} label="Paid out" value={formatKobo(balance.lifetimePaidOutKobo)} />
    </View> : null}
    <View style={{ gap: 14, padding: 18, borderRadius: 22, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {periods.map(p => <MotionPressable key={p} accessibilityRole="button" accessibilityState={{ selected: p === period }} onPress={() => { setPeriod(p); setData(undefined); }} style={{ paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, backgroundColor: p === period ? c.gold : c.raised }}>
          <Text style={{ fontFamily: f.semibold, fontSize: 12, color: p === period ? '#1a1206' : c.text }}>{periodLabel(p)}</Text>
        </MotionPressable>)}
      </ScrollView>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}><Text style={type.heading}>{period === periods[0] ? 'This month so far' : periodLabel(period)}</Text><Text style={{ fontFamily: f.title, fontSize: 20, color: c.gold }}>{s ? formatKobo(s.totalKobo) : '—'}</Text></View>
      {sources.map((x, i) => <SourceBar key={x.label} {...x} max={max} delay={i * 80} />)}
      {data ? <Text style={[type.small, { fontSize: 11 }]}>{data.platinumCredits} Platinum credit{data.platinumCredits === 1 ? '' : 's'} spent on your chapters. Shares are worked out after VAT and payment fees, and become payable {data.holdDays} days after they’re earned.</Text> : null}
    </View>
    {uid ? <BankAccount uid={uid} /> : null}
    <View style={{ gap: 10 }}>
      <Text style={type.heading}>Activity</Text>
      {data && data.recentEntries.length === 0 ? <Text style={type.body}>Nothing yet. Entries appear the moment a reader unlocks a chapter, tips you, sends a gift or buys your packs.</Text> : null}
      {data?.recentEntries.map((e, i) => <Animated.View key={e.id} entering={FadeInDown.delay(Math.min(i, 10) * 40).reduceMotion(ReduceMotion.System)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
        <View style={{ flex: 1 }}><Text style={{ fontFamily: f.semibold, color: c.text, fontSize: 13 }}>{ENTRY_LABEL[e.type] ?? e.type}</Text><Text numberOfLines={2} style={type.small}>{e.description} · {shortDate(e.createdAt)}</Text></View>
        <Text style={{ fontFamily: f.semibold, fontSize: 13, color: e.amountKobo < 0 ? c.muted : c.green }}>{e.amountKobo > 0 ? '+' : ''}{formatKobo(e.amountKobo)}</Text>
      </Animated.View>)}
    </View>
  </ScrollView>;
}
