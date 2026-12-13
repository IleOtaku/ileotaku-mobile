import { useMemo , useCallback, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useLoad } from '@/hooks/useLoad';
import { useSession } from '@/providers/Session';
import { hasPlatinum } from '@/lib/accountPreferences';
import { obaActiveNow, MEMBERSHIP_LIMITS } from '@/shared/oba';
import { ObaShowcase } from '@/components/flair/ObaShowcase';
import { MembershipBadge } from '@/components/flair/MembershipBadge';
import { leavePendingCheckout, membershipCatalog, pendingPayment, purchaseByCard, purchaseByCoins, verifyPendingPayment, type Purchase } from '@/lib/membership';
import { readableError } from '@/lib/policy';
import { type Colors, useColors } from '@/lib/theme';
import { Button, Busy, Label, Notice, type } from '@/components/ui';
import { Reveal } from '@/components/Motion';
import { storeDistribution } from '@/lib/distribution';
const money = (value: number) => `₦${value.toLocaleString()}`;
export default function Pricing() {
  const { user } = useSession();
  return storeDistribution ? <StoreMembership /> : <MembershipScreen key={user?.uid || 'guest'} />;
}
function StoreMembership() {
  const { user, profile } = useSession();
  return <ScrollView contentContainerStyle={{ padding: 24, gap: 22, paddingBottom: 70 }}><Label>YOUR ILEOTAKU ACCOUNT</Label><Text style={type.title}>{hasPlatinum(profile) ? 'Your Platinum world.' : 'Make yourself at home.'}</Text><Text style={type.body}>{hasPlatinum(profile) ? `Your existing membership is active${profile?.platinumUntil ? ` until ${new Date(profile.platinumUntil).toLocaleDateString()}` : ''}.` : 'Enjoy free stories, comics, original animation and your community. Sign in to sync the library and access already included with your account.'}</Text><Text style={type.small}>Purchases are not offered in this version.</Text>{!user && <Button title="Sign in" onPress={() => router.push('/auth')} />}<Button secondary title="Back to your worlds" onPress={() => router.replace('/(tabs)')} /></ScrollView>;
}
function MembershipScreen() {
  const c = useColors();
  const card = useMemo(() => createCard(c), [c]);

  const { user, profile } = useSession(), { data, loading, error, reload } = useLoad(membershipCatalog, 'membership');
  const [busy, setBusy] = useState(false), [pending, setPending] = useState<string | null>(null), [message, setMessage] = useState('');
  const uid = user?.uid, platinum = hasPlatinum(profile), oba = obaActiveNow(profile);
  useFocusEffect(useCallback(() => { let alive = true; if (uid) void pendingPayment(uid).then(value => { if (alive) setPending(value); }).catch(() => { if (alive) setMessage('Your pending payment could not be loaded. Try again.'); }); return () => { alive = false; }; }, [uid]));
  async function buy(item: Purchase, coins = false) {
    if (!uid) return router.push('/auth');
    if (busy) return;
    setBusy(true); setMessage('');
    try { if (coins && item.item !== 'coins') await purchaseByCoins(uid, item); else if (!await purchaseByCard(uid, item)) return; setMessage('Payment confirmed. Your account is updated.'); }
    catch (e) { setMessage(readableError(e)); } finally { try { setPending(await pendingPayment(uid)); } catch {} setBusy(false); }
  }
  function review(item: Purchase, amount: string, coins = false) { Alert.alert('Review your purchase', `${amount}. ${coins ? 'Coins will be deducted from your balance.' : 'Continue to secure Paystack checkout. Your purchase is granted only after payment is verified.'}`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Continue', onPress: () => { void buy(item, coins); } }]); }
  if (loading) return <Busy />;
  if (error || !data) return <Notice title="Pricing couldn’t load" detail={error || 'Try again in a moment.'} action="Try again" onAction={reload} />;
  return <ScrollView contentContainerStyle={{ padding: 24, gap: 22, paddingBottom: 90 }}>
    <Reveal><Label>A LITTLE MORE POSSIBILITY</Label><Text style={[type.title, { marginVertical: 12 }]}>Your world,{'\n'}in Platinum<Text style={{ color: c.gold }}>.</Text></Text><Text style={type.body}>One membership across your phone and the web. Prices below come from the payment server.</Text></Reveal>
    <View style={{ gap: 14 }}>
      <Label>OBA · FOR PEOPLE WHO WANT TO BE SEEN</Label>
      <ObaShowcase name={profile?.displayName || 'Your name'} photoURL={profile?.photoURL} />
      {oba && <View style={[card, { borderColor: '#d4a84388' }]}><MembershipBadge profile={profile} /><Text style={type.body}>{profile?.obaUntil && profile.obaUntil.startsWith('9999') ? 'Your Oba never ends.' : `Oba active until ${new Date(profile?.obaUntil ?? '').toLocaleDateString()}`}</Text><Button title="Open your flair studio" onPress={() => router.push('/flair')} /></View>}
      <LinearGradient colors={['#3a2a0c', '#19140d']} style={card}>{['Everything in Platinum, included', `${MEMBERSHIP_LIMITS.oba.credits.toLocaleString()} reading credits every month`, 'An animated name everyone sees: gold, aurora, fire, neon, glitch, kente…', 'An aura around your picture, everywhere it shows', 'A full-screen entrance when people open your profile', 'The Oba crown beside your name', `${MEMBERSHIP_LIMITS.oba.storySeconds / 60}-minute stories and ${MEMBERSHIP_LIMITS.oba.voiceSeconds / 60}-minute voice notes`].map(item => <Text key={item} style={type.body}>👑 {item}</Text>)}</LinearGradient>
      {(data.obaPlans ?? []).map(plan => <View key={plan.tier} style={[card, { borderColor: '#d4a84366' }]}><Label>{plan.label.toUpperCase()}</Label><Text style={type.heading}>{money(plan.priceNGN)} <Text style={type.small}>/ {plan.months === 12 ? 'year' : 'month'}</Text></Text><Text style={type.small}>Or {plan.coins.toLocaleString()} coins · Balance: {(profile?.coins || 0).toLocaleString()}</Text><Button title={oba ? `Extend Oba (${plan.months === 12 ? 'a year' : 'a month'})` : `Become Oba ${plan.months === 12 ? 'for a year' : 'monthly'}`} disabled={busy || !!pending} onPress={() => review({ item: 'platinum', tier: plan.tier }, `${money(plan.priceNGN)} for ${plan.months} month${plan.months === 1 ? '' : 's'} of Oba`)} /><Button secondary title={`Pay ${plan.coins.toLocaleString()} coins`} disabled={busy || !user || (profile?.coins || 0) < plan.coins} onPress={() => review({ item: 'platinum', tier: plan.tier }, `${plan.coins.toLocaleString()} coins for Oba`, true)} /></View>)}
      {!data.obaPlans && <Text style={type.small}>Oba checkout is coming to the app shortly. You can join on ileotaku.com today.</Text>}
    </View>
    {platinum && !oba && <View style={card}><Label>PLATINUM ACTIVE</Label><Text style={type.body}>{profile?.platinumUntil ? `Active until ${new Date(profile.platinumUntil).toLocaleDateString()}` : 'Your Platinum membership is active.'}</Text><Text style={type.small}>Renewals extend your membership. Your existing time is kept.</Text></View>}
    <LinearGradient colors={['#382b17', '#19140d']} style={card}><Label>MORE ROOM TO MAKE IT YOURS</Label>{['Premium chapters included', 'Midnight, Sakura and Matrix reading themes', 'Conversation colors and wallpapers', 'Your own profile tagline', 'Reading-activity privacy and anonymous visits', 'Daily reading reminders', 'Platinum badge and higher story limits'].map(item => <Text key={item} style={type.body}>✦ {item}</Text>)}</LinearGradient>
    {pending && <View style={card}><Label>PAYMENT AWAITING CONFIRMATION</Label><Text selectable style={type.small}>Reference: {pending}</Text><Button title="Check payment status" loading={busy} onPress={() => { if (!uid || busy) return; setBusy(true); void verifyPendingPayment(uid).then(ok => { if (ok) { setPending(null); setMessage('Payment confirmed. Your account is updated.'); } }).catch(e => setMessage(readableError(e))).finally(() => setBusy(false)); }} /><Button secondary title="I cancelled checkout — start another" disabled={busy} onPress={() => Alert.alert('Leave this checkout?', 'If money was debited, keep the reference shown above. The server can still credit a verified payment even after you leave this checkout.', [{ text: 'Keep checking', style: 'cancel' }, { text: 'Leave checkout', onPress: () => { if (uid) void leavePendingCheckout(uid).then(() => setPending(null)).catch(e => setMessage(readableError(e))); } }])} /><Text style={type.small}>Closing checkout never counts as payment.</Text></View>}
    {!!message && <Text accessibilityRole="alert" style={type.body}>{message}</Text>}
    {oba ? <View style={card}><Label>PLATINUM</Label><Text style={type.body}>Everything in Platinum is already part of your Oba, so there’s nothing extra to buy.</Text></View> : data.plans.map(plan => <View key={plan.tier} style={card}><Label>{plan.label.toUpperCase()}</Label><Text style={type.heading}>{money(plan.priceNGN)} <Text style={type.small}>/ {plan.months === 12 ? 'year' : 'month'}</Text></Text><Text style={type.small}>Or {plan.coins.toLocaleString()} coins · Balance: {(profile?.coins || 0).toLocaleString()}</Text><Button title={platinum ? `Extend ${plan.label.toLowerCase()} membership` : `Choose ${plan.label.toLowerCase()}`} disabled={busy || !!pending} onPress={() => review({ item: 'platinum', tier: plan.tier }, `${money(plan.priceNGN)} for ${plan.months} month${plan.months === 1 ? '' : 's'}`)} /><Button secondary title={`Pay ${plan.coins} coins`} disabled={busy || !user || (profile?.coins || 0) < plan.coins} onPress={() => review({ item: 'platinum', tier: plan.tier }, `${plan.coins} coins`, true)} /></View>)}
    <View style={card}><Label>WHITE VERIFICATION</Label><Text style={type.body}>{money(data.verification.priceNGN)} or {data.verification.coins} coins for {data.verification.days} days.</Text><Text style={type.small}>Creator blue and publisher purple verification use the free application process.</Text><Button secondary title="Get white verification" disabled={busy || !!pending || profile?.verifiedType === 'creator' || profile?.verifiedType === 'publisher'} onPress={() => review({ item: 'verification' }, `${money(data.verification.priceNGN)} for ${data.verification.days} days`)} /><Button secondary title={`Use ${data.verification.coins} coins`} disabled={busy || !user || (profile?.coins || 0) < data.verification.coins || profile?.verifiedType === 'creator' || profile?.verifiedType === 'publisher'} onPress={() => review({ item: 'verification' }, `${data.verification.coins} coins`, true)} /></View>
    <Label>COINS, WHEN YOU WANT THEM</Label>{data.packs.map(pack => <View key={pack.id} style={card}><Text style={type.heading}>{pack.label}</Text><Text style={type.small}>{money(pack.priceNGN)} · {pack.coins + pack.bonus} coins total</Text><Button secondary title={`Buy for ${money(pack.priceNGN)}`} disabled={busy || !!pending} onPress={() => review({ item: 'coins', packId: pack.id }, `${money(pack.priceNGN)} for ${pack.coins + pack.bonus} coins`)} /></View>)}
    <Text style={type.small}>Charges are in NGN. The server confirms the amount, recipient and payment status before granting anything.</Text>
  </ScrollView>;
}
const createCard = (c: Colors) => ({ padding: 22, gap: 14, borderRadius: 24, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border });
