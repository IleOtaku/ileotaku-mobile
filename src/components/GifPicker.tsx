import { useEffect, useState } from 'react';
import { FlatList, Text, TextInput } from 'react-native';
import { Image } from 'expo-image';
import { api } from '@/lib/api';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { NativeSheet } from './NativeSheet';
import { MotionPressable } from './Motion';
import { Busy, type } from './ui';

export type PickedGif = { url: string; width: number; height: number };
type Gif = { id: string; previewUrl: string; fullUrl: string; width: number; height: number; description?: string };

/** GIFs from the website's /api/gifs (Tenor, key kept on the server): featured, or a search. */
export function GifPicker({ pick, close }: { pick: (gif: PickedGif) => void; close: () => void }) {
  const c = useColors();
  const [query, setQuery] = useState(''), [gifs, setGifs] = useState<Gif[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      setLoading(true);
      void api<{ gifs?: Gif[] }>(`/api/gifs${query.trim() ? `?q=${encodeURIComponent(query.trim().slice(0, 100))}` : ''}`, undefined, false)
        .then(result => { if (alive) { setGifs((result.gifs ?? []).filter(gif => /^https:\/\/media\d*\.tenor\.com\//.test(gif.fullUrl))); setError(''); } })
        .catch(e => { if (alive) setError(readableError(e)); })
        .finally(() => { if (alive) setLoading(false); });
    }, query ? 350 : 0);
    return () => { alive = false; clearTimeout(timer); };
  }, [query]);
  return <NativeSheet title="Add a GIF" close={close} scroll={false}>
    <TextInput accessibilityLabel="Search GIFs" value={query} onChangeText={setQuery} placeholder="Search GIFs" placeholderTextColor={c.dim} style={{ color: c.text, fontFamily: f.body, fontSize: 14, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }} />
    {loading ? <Busy /> : error ? <Text style={type.body}>{error}</Text> : <FlatList data={gifs} keyExtractor={gif => gif.id} numColumns={3} style={{ maxHeight: 420 }} columnWrapperStyle={{ gap: 6 }} contentContainerStyle={{ gap: 6 }} ListEmptyComponent={<Text style={type.body}>No GIFs found.</Text>} renderItem={({ item }) => <MotionPressable accessibilityLabel={item.description || 'GIF'} onPress={() => { pick({ url: item.fullUrl, width: item.width, height: item.height }); close(); }} style={{ flex: 1 / 3 }}><Image source={item.previewUrl} style={{ width: '100%', aspectRatio: 1, borderRadius: 10, backgroundColor: '#ffffff10' }} contentFit="cover" /></MotionPressable>} />}
    <Text style={[type.small, { fontSize: 10 }]}>Powered by Tenor</Text>
  </NativeSheet>;
}
