import { useState } from 'react';
import { Alert, Switch, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { NativeSheet } from '@/components/NativeSheet';
import { MotionPressable } from '@/components/Motion';
import { Button, Label, type } from '@/components/ui';
import { useSession } from '@/providers/Session';
import { useExperience } from '@/providers/Experience';
import { sendGift } from '@/lib/gifts';
import { useColors, fonts as f } from '@/lib/theme';
import { GIFT_NOTE_MAX, GIFTS, maxQuantity, type GiftContext, type GiftDef } from '@/shared/gifts';
import { GiftBurst } from './GiftBurst';

const COMBOS = [1, 5, 10, 99];

/** Pick a gift, a combo and an optional note, then watch it land. Coins only; the server prices it. */
export function GiftSheet({ recipient, context, close }: { recipient: { uid: string; name: string }; context: GiftContext; close: () => void }) {
  const c = useColors(), { profile } = useSession(), { haptic } = useExperience();
  const [gift, setGift] = useState<GiftDef>(GIFTS[0] as GiftDef), [quantity, setQuantity] = useState(1), [note, setNote] = useState(''), [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false), [landed, setLanded] = useState<{ gift: GiftDef; quantity: number } | null>(null);
  const balance = profile?.coins ?? 0, max = maxQuantity(gift), qty = Math.min(quantity, max), total = gift.coins * qty;
  async function send() {
    if (busy) return;
    setBusy(true);
    const result = await sendGift({ toUid: recipient.uid, giftId: gift.id, quantity: qty, context, ...(note.trim() ? { note: note.trim() } : {}), anonymous });
    setBusy(false);
    if (result.ok) { setNote(''); setLanded({ gift, quantity: qty }); return; }
    if (result.insufficient) Alert.alert('Not enough coins', `This gift needs ${total.toLocaleString()} coins and you have ${balance.toLocaleString()}.`, [{ text: 'Not now', style: 'cancel' }, { text: 'Get coins', onPress: () => { close(); router.push('/pricing'); } }]);
    else Alert.alert('Couldn’t send the gift', result.message);
  }
  if (landed) return <GiftBurst gift={landed.gift} quantity={landed.quantity} to={recipient.name} onDone={() => { setLanded(null); close(); }} />;
  return <NativeSheet title={`Send ${recipient.name} a gift`} close={busy ? () => {} : close}>
    <View style={{ gap: 18 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Label>YOUR COINS</Label><Text style={{ color: c.goldLight, fontFamily: f.title, fontSize: 15 }}>🪙 {balance.toLocaleString()}</Text></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {GIFTS.map(item => {
          const on = item.id === gift.id;
          return <MotionPressable key={item.id} accessibilityLabel={`${item.name}, ${item.coins.toLocaleString()} coins`} accessibilityState={{ selected: on }} onPress={() => { haptic(); setGift(item); setQuantity(1); }} style={{ width: '30.5%', borderRadius: 18, overflow: 'hidden', borderWidth: on ? 2 : 1, borderColor: on ? item.colors[1] : c.border }}>
            <LinearGradient colors={on ? [`${item.colors[0]}cc`, `${item.colors[1]}55`] : [c.raised, c.surface]} style={{ alignItems: 'center', paddingVertical: 12, paddingHorizontal: 6, gap: 4 }}>
              <Text style={{ fontSize: on ? 38 : 32 }}>{item.emoji}</Text>
              <Text numberOfLines={1} style={{ color: c.text, fontFamily: f.semibold, fontSize: 11 }}>{item.name}</Text>
              <Text style={{ color: c.goldLight, fontFamily: f.body, fontSize: 10 }}>🪙 {item.coins.toLocaleString()}</Text>
            </LinearGradient>
          </MotionPressable>;
        })}
      </View>
      <Text style={[type.small, { textAlign: 'center' }]}>{gift.emoji} {gift.blurb}</Text>
      {max > 1 && <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>{COMBOS.map(n => <MotionPressable key={n} accessibilityLabel={`Send ${n}`} accessibilityState={{ selected: qty === n }} onPress={() => setQuantity(n)} style={{ paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, backgroundColor: qty === n ? c.gold : c.raised, borderWidth: 1, borderColor: qty === n ? c.gold : c.border }}><Text style={{ color: qty === n ? c.bg : c.text, fontFamily: f.title, fontSize: 13 }}>×{n}</Text></MotionPressable>)}</View>}
      <TextInput value={note} onChangeText={setNote} maxLength={GIFT_NOTE_MAX} placeholder="Add a note (optional)" placeholderTextColor={c.dim} style={{ color: c.text, fontFamily: f.body, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 13, backgroundColor: c.surface }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={type.body}>Send anonymously</Text><Switch value={anonymous} onValueChange={setAnonymous} trackColor={{ true: c.gold }} /></View>
      <Button title={busy ? 'Sending…' : `Send ${qty > 1 ? `×${qty} ` : ''}for ${total.toLocaleString()} coins`} loading={busy} disabled={total > balance} onPress={() => { void send(); }} />
      {total > balance && <><Text style={[type.small, { textAlign: 'center', color: c.danger }]}>You need {(total - balance).toLocaleString()} more coins for this.</Text><Button secondary title="Get coins" onPress={() => { close(); router.push('/pricing'); }} /></>}
      <Text style={[type.small, { textAlign: 'center' }]}>Gifts go to {recipient.name} as creator earnings. Every gift you send climbs your gifter level.</Text>
    </View>
  </NativeSheet>;
}
