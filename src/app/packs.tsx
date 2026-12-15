import { useCallback, useState } from 'react';
import { Alert, RefreshControl, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useExperience } from '@/providers/Experience';
import { hasPlatinum } from '@/lib/accountPreferences';
import { buyPack, equipPack, ownedPacks, packCatalogue, useFlairRecord } from '@/lib/flair';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { Avatar } from '@/components/Avatar';
import { Busy, Button, Label, Notice, type } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';
import { FxSprite } from '@/components/flair/FxSprite';
import { AuraFrame } from '@/components/flair/Aura';
import { StyledName } from '@/components/flair/FlairName';
import { Entrance } from '@/components/flair/Entrance';
import { daysLeft, packItem, packOnSale, packPrice, packVaulted, STYLE_LABELS, type FlairPack } from '@/shared/packs';

/**
 * Flair packs: an animated name, an aura and an entrance in one set, bought with coins and kept for
 * good. Limited packs leave the store when their window closes; owners keep wearing them forever.
 */
export default function Packs() {
  const c = useColors(), { user, profile } = useSession(), { haptic } = useExperience();
  const record = useFlairRecord(user?.uid);
  const [packs, setPacks] = useState<FlairPack[] | null>(null), [owned, setOwned] = useState<Set<string>>(new Set()), [error, setError] = useState('');
  const [busy, setBusy] = useState(''), [refreshing, setRefreshing] = useState(false), [preview, setPreview] = useState<FlairPack | null>(null);
  const uid = user?.uid;
  const refresh = useCallback(async () => {
    try {
      const [catalogue, mine] = await Promise.all([packCatalogue(), uid ? ownedPacks(uid) : Promise.resolve(new Set<string>())]);
      setPacks(catalogue); setOwned(mine); setError('');
    } catch (e) { setError(readableError(e)); }
  }, [uid]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  if (error && !packs) return <Notice title="The pack store couldn’t open." detail={error} action="Try again" onAction={() => { void refresh(); }} />;
  if (!packs) return <Busy />;
  const member = hasPlatinum(profile), name = profile?.displayName || 'Your name';
  const visible = packs.filter(p => packOnSale(p) || owned.has(p.id));
  async function buy(pack: FlairPack) {
    if (!uid) { router.push('/auth'); return; }
    const price = packPrice(pack);
    Alert.alert(`Buy ${pack.name}?`, `${price.toLocaleString()} coins. You keep it for good${pack.windows?.length ? ', even after it leaves the store' : ''}.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Buy', onPress: () => {
      setBusy(pack.id);
      void buyPack(pack.id).then(async result => {
        haptic('success');
        await refresh();
        Alert.alert(result.alreadyOwned ? 'Already yours' : 'It’s yours ✨', result.edition ? `${pack.name} · edition #${result.edition}. Wear it now?` : 'Wear it now?', [{ text: 'Later', style: 'cancel' }, { text: 'Wear it', onPress: () => { void wear(pack); } }]);
      }).catch(e => Alert.alert('Couldn’t buy this pack', readableError(e))).finally(() => setBusy(''));
    } }]);
  }
  async function wear(pack: FlairPack | null) {
    setBusy(pack?.id ?? 'off');
    try { await equipPack(pack?.id ?? null, 'all'); haptic('success'); } catch (e) { Alert.alert('Couldn’t change your flair', readableError(e)); } finally { setBusy(''); }
  }
  const wearing = (id: string) => record?.packName?.packId === id || record?.packAura?.packId === id || record?.packEntrance?.packId === id;
  return <>
    <ScrollView contentContainerStyle={{ padding: 22, gap: 22, paddingBottom: 90 }} refreshControl={<RefreshControl tintColor={c.gold} refreshing={refreshing} onRefresh={() => { setRefreshing(true); void refresh().finally(() => setRefreshing(false)); }} />}>
      <Reveal><Label>FLAIR PACKS</Label><Text style={[type.title, { marginTop: 10 }]}>Wear a whole look<Text style={{ color: c.gold }}>.</Text></Text><Text style={[type.body, { marginTop: 8 }]}>A name effect, an aura and an entrance in one pack. Bought with coins, yours for good. {member ? `Balance: 🪙 ${(profile?.coins ?? 0).toLocaleString()}` : 'Packs are for Platinum and Oba members.'}</Text></Reveal>
      <Button secondary title="🎨 Make your own pack" onPress={() => router.push('/pack-create')} />
      {!member && <Button title="See Platinum and Oba" onPress={() => router.push('/pricing')} />}
      {(record?.packName || record?.packAura || record?.packEntrance) && <Button secondary title="Take off pack items" loading={busy === 'off'} onPress={() => { void wear(null); }} />}
      {visible.length === 0 && <Text style={type.body}>No packs are on sale right now. Check back soon.</Text>}
      {visible.map(pack => {
        const mine = owned.has(pack.id), left = daysLeft(pack), vaulted = packVaulted(pack), on = wearing(pack.id);
        const nameItem = packItem(pack, 'name'), auraItem = packItem(pack, 'aura');
        return <View key={pack.id} style={{ borderRadius: 26, overflow: 'hidden', borderWidth: on ? 2 : 1, borderColor: on ? pack.accent : c.border }}>
          <LinearGradient colors={[`${pack.accent}55`, c.surface, c.surface]} style={{ padding: 20, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {pack.official && pack.windows?.length ? <Tag color="#ff6b6b" text={vaulted ? 'VAULTED' : 'LIMITED'} /> : null}
              {left !== null && !vaulted && <Tag color={c.goldLight} text={`${left} DAY${left === 1 ? '' : 'S'} LEFT`} />}
              {!pack.official && pack.creatorName && <Tag color={c.muted} text={`BY ${pack.creatorName.toUpperCase()}`} />}
              {mine && <Tag color={c.green} text={on ? 'WEARING' : 'OWNED'} />}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
              <AuraFrame look={{ aura: 'halo', accent: pack.accent, packAura: auraItem }} size={64}><Avatar name={name} uri={profile?.photoURL} size={64} /></AuraFrame>
              <View style={{ flex: 1, gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><StyledName look={{ name: 'gold', accent: pack.accent, packName: nameItem }} style={{ fontFamily: f.title, fontSize: 20 }}>{name}</StyledName>{nameItem.badge ? <FxSprite token={nameItem.badge} size={18} accent={nameItem.colors[0]} second={nameItem.colors[1]} /> : null}</View>
                <Text style={{ color: c.text, fontFamily: f.title, fontSize: 16 }}>{pack.name}</Text>
              </View>
            </View>
            {!!pack.tagline && <Text style={type.body}>{pack.tagline}</Text>}
            <Text style={type.small}>Name · {pack.items.name.label} ({STYLE_LABELS[pack.items.name.style] ?? pack.items.name.style}){'\n'}Aura · {pack.items.aura.label} ({STYLE_LABELS[pack.items.aura.motion] ?? pack.items.aura.motion}){'\n'}Entrance · {pack.items.entrance.label} ({STYLE_LABELS[pack.items.entrance.style] ?? pack.items.entrance.style})</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button style={{ flex: 1 }} secondary title="▶ Entrance" onPress={() => setPreview(pack)} />
              {mine ? <Button style={{ flex: 2 }} title={on ? 'Wearing ✓' : 'Wear it'} disabled={on} loading={busy === pack.id} onPress={() => { void wear(pack); }} />
                : <Button style={{ flex: 2 }} title={`🪙 ${packPrice(pack).toLocaleString()}`} disabled={!member || !packOnSale(pack) || (profile?.coins ?? 0) < packPrice(pack)} loading={busy === pack.id} onPress={() => { void buy(pack); }} />}
            </View>
            {!mine && member && (profile?.coins ?? 0) < packPrice(pack) && <MotionPressable onPress={() => router.push('/pricing')}><Text style={[type.small, { color: c.goldLight }]}>You need {(packPrice(pack) - (profile?.coins ?? 0)).toLocaleString()} more coins · Get coins →</Text></MotionPressable>}
          </LinearGradient>
        </View>;
      })}
    </ScrollView>
    {preview && <Entrance flair={{ uid: uid ?? 'preview', oba: false, accent: preview.accent, name: 'gold', aura: 'halo', entrance: 'crown', packName: packItem(preview, 'name'), packAura: packItem(preview, 'aura'), packEntrance: packItem(preview, 'entrance'), nameOn: true, auraOn: true, entranceOn: true }} name={name} photoURL={profile?.photoURL} onDone={() => setPreview(null)} />}
  </>;
}

function Tag({ text, color }: { text: string; color: string }) {
  return <View style={{ paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: `${color}88` }}><Text style={{ color, fontFamily: f.semibold, fontSize: 9, letterSpacing: 1.5 }}>{text}</Text></View>;
}
