import { useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, LinearTransition, ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { comicChecks, movePages, sortByName, MAX_PAGES } from '@/lib/comicPages';
import type { ChapterState, Page } from '@/hooks/useChapterDraft';

/**
 * The comic studio: a page board you can sort, reorder in bulk and check, and a reader preview
 * that scrolls exactly like the app's vertical reader.
 */
export function ComicEditor({ workTitle, state, update, readOnly, statusLine, busy, onSave, onStop, onPublish, onSettings, onClose }: {
  workTitle: string; state: ChapterState; update: (p: Partial<ChapterState> | ((s: ChapterState) => Partial<ChapterState>)) => void; readOnly: boolean;
  statusLine: string; busy: boolean; onSave: () => void; onStop: () => void; onPublish: () => void; onSettings: () => void; onClose: () => void;
}) {
  const c = useColors(), { width } = useWindowDimensions();
  const [mode, setMode] = useState<'board' | 'preview'>('board'), [picked, setPicked] = useState<number[]>([]), [ratios, setRatios] = useState<Record<string, number>>({});
  const pages = state.pages, columns = width > 700 ? 5 : 3, tile = (Math.min(width, 1000) - 32 - (columns - 1) * 10) / columns;
  const checks = comicChecks(pages), uploaded = pages.filter(p => p.url).length, locked = readOnly || busy;
  const tap = () => { void Haptics.selectionAsync().catch(() => {}); };
  const setPages = (fn: (p: Page[]) => Page[]) => update(s => ({ pages: fn(s.pages) }));

  async function add(from: 'library' | 'files', at = pages.length, replace = false) {
    try {
      const room = replace ? 1 : MAX_PAGES - pages.length;
      if (room <= 0) throw Error(`A chapter holds up to ${MAX_PAGES} pages.`);
      let next: Page[] = [];
      if (from === 'library') {
        const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: !replace, orderedSelection: true, selectionLimit: room, quality: 1 });
        if (!r.canceled) next = r.assets.map(a => ({ uri: a.uri, name: a.fileName || 'page.jpg', mimeType: a.mimeType || 'image/jpeg', width: a.width, height: a.height }));
      } else {
        const r = await DocumentPicker.getDocumentAsync({ type: ['image/png', 'image/jpeg', 'image/webp'], multiple: !replace, copyToCacheDirectory: true });
        if (!r.canceled) next = sortByName(r.assets.map(a => ({ uri: a.uri, name: a.name, mimeType: a.mimeType || 'image/jpeg' })));
      }
      next = next.slice(0, room);
      if (!next.length) return;
      setPages(list => replace ? list.map((p, i) => i === at ? next[0]! : p) : [...list.slice(0, at), ...next, ...list.slice(at)]);
      setPicked([]); tap();
    } catch (e) { Alert.alert('Couldn’t add pages', readableError(e)); }
  }
  const addMenu = (at?: number) => Alert.alert('Add pages', 'Pick several at once; they keep the order you tap them in. Files are sorted by name (001, 002…).', [
    { text: 'From gallery', onPress: () => { void add('library', at); } }, { text: 'From Files', onPress: () => { void add('files', at); } }, { text: 'Cancel', style: 'cancel' },
  ]);
  const move = (to: 'up' | 'down' | 'start' | 'end') => { setPages(list => movePages(list, picked, to).pages); setPicked(sel => movePages(pages, sel, to).selected); tap(); };
  const remove = () => Alert.alert(`Remove ${picked.length} page${picked.length === 1 ? '' : 's'}?`, undefined, [{ text: 'Keep', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => { const drop = new Set(picked); setPages(list => list.filter((_, i) => !drop.has(i))); setPicked([]); } }]);
  const toggle = (i: number) => { setPicked(sel => sel.includes(i) ? sel.filter(x => x !== i) : [...sel, i].sort((a, b) => a - b)); tap(); };

  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, gap: 4 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={8} style={{ padding: 8 }}><Ionicons name="chevron-back" size={22} color={c.text} /></Pressable>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: c.dim, fontFamily: f.body, fontSize: 10, letterSpacing: 1 }}>{workTitle.toUpperCase()} · CH. {state.number}</Text>
        <Text numberOfLines={1} style={{ color: c.text, fontFamily: f.title, fontSize: 15 }}>{state.title || 'Untitled chapter'}</Text>
      </View>
      {!readOnly ? <Pressable accessibilityRole="button" accessibilityLabel="Chapter settings" onPress={onSettings} hitSlop={8} style={{ padding: 8 }}><Ionicons name="settings-outline" size={20} color={c.text} /></Pressable> : null}
      {!readOnly ? <Pressable accessibilityRole="button" accessibilityLabel={busy ? 'Stop uploading' : 'Save'} onPress={busy ? onStop : onSave} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, backgroundColor: busy ? c.raised : c.gold }}><Text style={{ color: busy ? c.text : '#1d1408', fontFamily: f.semibold, fontSize: 13 }}>{busy ? 'Stop' : 'Save'}</Text></Pressable> : null}
    </View>
    <View style={{ flexDirection: 'row', marginHorizontal: 16, marginBottom: 8, padding: 4, borderRadius: 14, backgroundColor: c.surface }}>
      {(['board', 'preview'] as const).map(m => <Pressable key={m} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} onPress={() => setMode(m)} style={{ flex: 1, paddingVertical: 8, borderRadius: 11, alignItems: 'center', backgroundColor: mode === m ? c.raised : 'transparent' }}>
        <Text style={{ color: mode === m ? c.goldLight : c.muted, fontFamily: f.semibold, fontSize: 12 }}>{m === 'board' ? `Pages · ${pages.length}` : 'Reader preview'}</Text>
      </Pressable>)}
    </View>
    {statusLine ? <Text style={{ color: c.gold, fontFamily: f.body, fontSize: 12, paddingHorizontal: 18, marginBottom: 6 }}>{statusLine}</Text> : null}

    {mode === 'preview' ? <FlatList data={pages} keyExtractor={(p, i) => `${p.uri}:${i}`} initialNumToRender={3} windowSize={5}
      ListHeaderComponent={<View style={{ padding: 22, gap: 8 }}><Text style={{ color: c.gold, fontFamily: f.semibold, fontSize: 9, letterSpacing: 2 }}>CHAPTER {state.number}</Text><Text style={{ color: c.text, fontFamily: f.title, fontSize: 26 }}>{state.title || 'Untitled chapter'}</Text><Text style={{ color: c.dim, fontFamily: f.body, fontSize: 11 }}>{pages.length} pages · exactly how the vertical reader shows them</Text></View>}
      renderItem={({ item }) => <Image source={item.uri} contentFit="contain" style={{ width, aspectRatio: ratios[item.uri] ?? (item.width && item.height ? item.width / item.height : 0.7) }} onLoad={e => { const r = e.source.width / e.source.height; if (r && Math.abs((ratios[item.uri] ?? 0) - r) > 0.001) setRatios(m => ({ ...m, [item.uri]: r })); }} />}
      ListEmptyComponent={<Text style={{ color: c.dim, textAlign: 'center', padding: 30, fontFamily: f.body }}>No pages yet.</Text>} />
      : <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 160, gap: 14 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Stat label="Pages" value={`${pages.length}/${MAX_PAGES}`} />
          <Stat label="Uploaded" value={`${uploaded}/${pages.length}`} />
          <Stat label="Read time" value={`~${Math.max(1, Math.round(pages.length * 7 / 60))} min`} />
        </View>
        {checks.length ? <View style={{ gap: 6, padding: 12, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
          {checks.map(ch => <View key={ch.text} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}><Ionicons name={ch.level === 'error' ? 'alert-circle' : 'information-circle-outline'} size={16} color={ch.level === 'error' ? c.danger : c.gold} /><Text style={{ flex: 1, color: c.muted, fontFamily: f.body, fontSize: 12 }}>{ch.text}</Text></View>)}
        </View> : null}
        {!locked && pages.length > 1 ? <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <SmallButton icon="text-outline" label="Sort by file name" onPress={() => { setPages(list => sortByName(list)); setPicked([]); }} />
          <SmallButton icon="swap-vertical-outline" label="Reverse order" onPress={() => { setPages(list => [...list].reverse()); setPicked([]); }} />
          <SmallButton icon={picked.length ? 'close-outline' : 'checkmark-done-outline'} label={picked.length ? 'Clear selection' : 'Select all'} onPress={() => setPicked(picked.length ? [] : pages.map((_, i) => i))} />
        </View> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {pages.map((page, i) => {
            const on = picked.includes(i), low = !!page.width && page.width < 720;
            return <Animated.View key={`${page.uri}:${i}`} layout={LinearTransition.springify().damping(18).reduceMotion(ReduceMotion.System)} entering={ZoomIn.delay(Math.min(i, 12) * 25).reduceMotion(ReduceMotion.System)}>
              <Pressable accessibilityRole="checkbox" accessibilityLabel={`Page ${i + 1}`} accessibilityState={{ checked: on }} disabled={locked} onPress={() => toggle(i)}
                style={{ width: tile, height: tile * 1.45, borderRadius: 12, overflow: 'hidden', borderWidth: on ? 3 : 1, borderColor: on ? c.gold : c.border, backgroundColor: c.raised, transform: [{ scale: on ? 0.95 : 1 }] }}>
                <Image source={page.uri} contentFit="cover" contentPosition="top" style={{ flex: 1 }} />
                <View style={{ position: 'absolute', left: 6, top: 6, minWidth: 24, paddingHorizontal: 6, height: 22, borderRadius: 11, backgroundColor: on ? c.gold : '#000b', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: on ? '#1d1408' : '#fff', fontFamily: f.semibold, fontSize: 11 }}>{i + 1}</Text></View>
                <View style={{ position: 'absolute', right: 6, top: 6, flexDirection: 'row', gap: 4 }}>
                  {low ? <View style={{ backgroundColor: '#b8860bdd', borderRadius: 8, paddingHorizontal: 5, paddingVertical: 2 }}><Text style={{ color: '#fff', fontSize: 9, fontFamily: f.semibold }}>LOW RES</Text></View> : null}
                  <Ionicons name={page.url ? 'cloud-done' : 'cloud-upload-outline'} size={16} color={page.url ? '#7ee2a8' : '#fff'} />
                </View>
              </Pressable>
            </Animated.View>;
          })}
          {!locked && pages.length < MAX_PAGES ? <Pressable accessibilityRole="button" accessibilityLabel="Add pages" onPress={() => addMenu()} style={{ width: tile, height: tile * 1.45, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.gold, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Ionicons name="add" size={30} color={c.gold} /><Text style={{ color: c.gold, fontFamily: f.semibold, fontSize: 12 }}>Add pages</Text>
          </Pressable> : null}
        </View>
        {!pages.length ? <Text style={{ color: c.muted, fontFamily: f.body, textAlign: 'center' }}>Export each page (or long webtoon strip) as PNG or JPG, at least 720px wide. 800–1600px reads best on phones.</Text> : null}
        {!readOnly && pages.length ? <Pressable accessibilityRole="button" onPress={() => setMode('preview')} style={{ alignSelf: 'center', flexDirection: 'row', gap: 6, alignItems: 'center', padding: 10 }}><Ionicons name="phone-portrait-outline" size={16} color={c.muted} /><Text style={{ color: c.muted, fontFamily: f.semibold, fontSize: 12 }}>Scroll through it like a reader</Text></Pressable> : null}
        {!readOnly && pages.length ? <Pressable accessibilityRole="button" disabled={busy} onPress={onPublish} style={{ marginTop: 4, padding: 16, borderRadius: 18, backgroundColor: c.gold, alignItems: 'center', opacity: busy ? 0.6 : 1 }}><Text style={{ color: '#1d1408', fontFamily: f.title }}>Publish this chapter</Text></Pressable> : null}
      </ScrollView>}

    {!locked && picked.length && mode === 'board' ? <Animated.View entering={FadeIn} style={{ position: 'absolute', left: 12, right: 12, bottom: 24, borderRadius: 20, padding: 8, backgroundColor: c.surface, borderWidth: 1, borderColor: c.gold + '66', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 14, elevation: 10 }}>
      <Text style={{ color: c.gold, fontFamily: f.semibold, fontSize: 11, paddingHorizontal: 8, paddingBottom: 4 }}>{picked.length} SELECTED</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 2 }}>
        <BarButton icon="play-skip-back-outline" label="To start" onPress={() => move('start')} />
        <BarButton icon="arrow-back" label="Earlier" onPress={() => move('up')} />
        <BarButton icon="arrow-forward" label="Later" onPress={() => move('down')} />
        <BarButton icon="play-skip-forward-outline" label="To end" onPress={() => move('end')} />
        {picked.length === 1 ? <BarButton icon="add-circle-outline" label="Insert after" onPress={() => addMenu(picked[0]! + 1)} /> : null}
        {picked.length === 1 ? <BarButton icon="sync-outline" label="Replace" onPress={() => { void add('library', picked[0]!, true); }} /> : null}
        <BarButton icon="trash-outline" label="Remove" danger onPress={remove} />
      </ScrollView>
    </Animated.View> : null}
  </SafeAreaView>;
}

function Stat({ label, value }: { label: string; value: string }) {
  const c = useColors();
  return <View style={{ flex: 1, padding: 12, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}><Text style={{ color: c.dim, fontFamily: f.body, fontSize: 10 }}>{label}</Text><Text style={{ color: c.text, fontFamily: f.title, fontSize: 16, marginTop: 2 }}>{value}</Text></View>;
}
function SmallButton({ icon, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void }) {
  const c = useColors();
  return <Pressable accessibilityRole="button" onPress={onPress} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}><Ionicons name={icon} size={14} color={c.gold} /><Text style={{ color: c.muted, fontFamily: f.semibold, fontSize: 12 }}>{label}</Text></Pressable>;
}
function BarButton({ icon, label, onPress, danger }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; danger?: boolean }) {
  const c = useColors();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 70, alignItems: 'center', gap: 4, paddingVertical: 6 }}><Ionicons name={icon} size={20} color={danger ? c.danger : c.text} /><Text style={{ color: danger ? c.danger : c.muted, fontFamily: f.body, fontSize: 10 }}>{label}</Text></Pressable>;
}
