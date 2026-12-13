import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { availableStickers, savedStickers } from '@/lib/stickers';
import { useLoad } from '@/hooks/useLoad';
import { safeMediaUrl } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { Button, Busy, Notice, type } from '../ui';
import { MotionPressable } from '../Motion';
export function StickerPicker({
  uid,
  pick,
}: {
  uid: string;
  pick: (url: string) => void;
}) {
  const c = useColors();

  const load = useLoad(async () => { const [packs, saved] = await Promise.all([availableStickers(uid), savedStickers(uid)]); return [...(saved.length ? [{ pack: { id: 'saved', name: 'Saved stickers' }, stickers: saved.map((item, index) => ({ ...item, keywords: ['saved sticker'], order: index })) }] : []), ...packs]; }, uid),
    [packIndex, setPackIndex] = useState(0),
    packs = load.data ?? [],
    selected = packs[packIndex] ?? packs[0];
  if (load.loading) return <Busy />;
  if (load.error)
    return (
      <Notice
        title="Your stickers couldn’t load."
        detail={load.error}
        action="Try again"
        onAction={() => {
          void load.reload();
        }}
      />
    );
  if (!selected)
    return (
      <View style={{ gap: 14 }}><Button secondary title="Browse sticker packs" onPress={() => router.push('/stickers')} /><Text style={type.body}>
        Your free and owned sticker packs will appear here when they’re
        available.
      </Text></View>
    );
  return (
    <View style={{ gap: 18 }}>
      <Button secondary title="Browse sticker packs" onPress={() => router.push('/stickers')} />
      <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
        {packs.map(({ pack }, index) => (
          <Button
            key={pack.id}
            title={pack.name}
            secondary={index !== packIndex}
            onPress={() => setPackIndex(index)}
          />
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {selected.stickers.map((sticker) => {
          const uri = safeMediaUrl(sticker.url);
          return uri ? (
            <MotionPressable
              key={sticker.id}
              accessibilityLabel={`Preview ${sticker.keywords.join(' ') || 'sticker'}`}
              onPress={() => pick(uri)}
              style={{
                width: 78,
                height: 88,
                borderRadius: 17,
                backgroundColor: c.raised,
                padding: 6,
              }}
            >
              <Image
                source={uri}
                contentFit="contain"
                style={{ width: '100%', height: '100%' }}
              />
            </MotionPressable>
          ) : null;
        })}
      </View>
    </View>
  );
}
