import { ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { libraryWorks } from '@/lib/data';
import { recentReads } from '@/lib/experience';
import { useColors, fonts as f } from '@/lib/theme';
import { safeMediaUrl } from '@/lib/policy';
import { MotionPressable } from '@/components/Motion';
import { type } from '@/components/ui';
export function ContinueReading() {
  const c = useColors();

  const { user, profile } = useSession();
  const ids = recentReads(profile?.readingProgress).slice(0, 6).map(([id]) => id);
  const load = useLoad(() => user && ids.length ? libraryWorks(ids, profile?.isAdult) : Promise.resolve([]), `${user?.uid ?? 'guest'}:${ids.join(',')}:${profile?.isAdult}`);
  if (!load.data?.length) return null;
  return <View style={{ gap: 14 }}><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={type.heading}>Right where you left off</Text><Ionicons name="time-outline" color={c.gold} size={20} /></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>{load.data.map(work => {
    const entry = profile?.readingProgress?.[work.id];
    if (!entry) return null;
    return <MotionPressable key={work.id} accessibilityLabel={`Continue ${work.title}, ${entry.progress} percent read`} onPress={() => router.push({ pathname: '/work/[id]', params: { id: work.id } })} style={{ width: 282, flexDirection: 'row', borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}><Image source={safeMediaUrl(work.coverImage)} contentFit="cover" style={{ width: 72, height: 108 }} /><View style={{ flex: 1, padding: 13, gap: 6 }}><Text style={{ color: c.text, fontFamily: f.title, fontSize: 14 }} numberOfLines={1}>{work.title}</Text><Text style={type.small} numberOfLines={1}>{entry.chapterLabel}</Text><View style={{ height: 3, backgroundColor: c.border, borderRadius: 2, marginTop: 5 }}><View style={{ width: `${Math.max(0, Math.min(100, entry.progress))}%`, height: 3, backgroundColor: c.gold, borderRadius: 2 }} /></View><Text style={{ color: c.gold, fontFamily: f.semibold, fontSize: 9 }}>{entry.progress}% READ  ·  CONTINUE →</Text></View></MotionPressable>;
  })}</ScrollView></View>;
}
