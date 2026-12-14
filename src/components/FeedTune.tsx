import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { forgetInterest, resetFeedInterests, topInterests, type TopInterests } from '@/lib/feedPreferences';
import { useColors, fonts as f } from '@/lib/theme';
import type { CreatorPost } from '@/shared/webTypes';
import { NativeSheet } from './NativeSheet';
import { Button, type } from './ui';

/** The website's feed filters (FeedClient FEED_FILTERS). They narrow what's already loaded. */
export type FeedFilter = 'all' | 'hasVideo' | 'hasSound' | 'africanBeats' | 'noSound';
export const FEED_FILTERS: { value: FeedFilter; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'hasVideo', label: 'Video' }, { value: 'hasSound', label: 'Has sound' },
  { value: 'africanBeats', label: 'African Beats' }, { value: 'noSound', label: 'No sound' },
];
export function passesFeedFilter(post: CreatorPost, filter: FeedFilter) {
  switch (filter) {
    case 'hasSound': return !!post.soundId;
    case 'hasVideo': return post.mediaType === 'video' || !!post.videoUrl;
    case 'africanBeats': return post.soundCategory === 'African Beats';
    case 'noSound': return !post.soundId;
    default: return true;
  }
}

/** Filters, plus "Your For You": what the feed has learned (on this device only), with a way to drop
 * a topic or start fresh, as on the website. */
export function FeedTune({ uid, filter, setFilter, close, onReset }: { uid?: string; filter: FeedFilter; setFilter: (value: FeedFilter) => void; close: () => void; onReset: () => void }) {
  const c = useColors();
  const [top, setTop] = useState<TopInterests | null>(null), [version, setVersion] = useState(0);
  useEffect(() => { let alive = true; void topInterests(uid, 6).then(value => { if (alive) setTop(value); }); return () => { alive = false; }; }, [uid, version]);
  const learning = top ? top.creators.length + top.sounds.length + top.works.length : 0;
  return <NativeSheet title="Tune your feed" close={close}>
    <Text style={type.small}>Show</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {FEED_FILTERS.map(item => <Pressable key={item.value} accessibilityRole="radio" accessibilityState={{ selected: filter === item.value }} onPress={() => setFilter(item.value)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: filter === item.value ? c.text : '#ffffff12' }}><Text style={{ fontFamily: f.semibold, fontSize: 12, color: filter === item.value ? c.bg : c.text }}>{item.label}</Text></Pressable>)}
    </View>
    <Text style={[type.label, { marginTop: 10 }]}>YOUR FOR YOU</Text>
    {top && top.tags.length === 0 && learning === 0 ? <Text style={type.body}>Watch, like and skip as usual. Your feed learns what you’re into from how you watch, on this device only.</Text> : <>
      {!!top?.tags.length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {top.tags.map(tag => <View key={tag} style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 16, borderWidth: 1, borderColor: '#ffffff22', paddingLeft: 12 }}>
          <Pressable accessibilityRole="link" accessibilityLabel={`Open #${tag}`} onPress={() => { close(); router.push({ pathname: '/tag/[tag]', params: { tag } }); }}><Text style={{ color: c.text, fontFamily: f.body, fontSize: 13 }}>#{tag}</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Show less #${tag}`} onPress={() => { void forgetInterest(uid, `t:${tag}`).then(() => setVersion(v => v + 1)); }} style={{ padding: 8 }}><Ionicons name="close" size={14} color={c.dim} /></Pressable>
        </View>)}
      </View>}
      {learning > 0 && top && <Text style={type.small}>Also learning from {top.creators.length} {top.creators.length === 1 ? 'creator' : 'creators'}{top.sounds.length ? `, ${top.sounds.length} ${top.sounds.length === 1 ? 'sound' : 'sounds'}` : ''}{top.works.length ? ` and ${top.works.length} series` : ''} you keep watching.</Text>}
    </>}
    <Button secondary title="Refresh your For You" onPress={() => { void resetFeedInterests(uid).then(() => { setVersion(v => v + 1); onReset(); close(); }); }} />
  </NativeSheet>;
}
