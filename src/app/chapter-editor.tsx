import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { useChapterDraft } from '@/hooks/useChapterDraft';
import { writingRoom } from '@/lib/creatorStudio';
import { canPriceChapters } from '@/shared/chapterPricing';
import { countWords } from '@/lib/writingTools';
import { useColors, fonts as f } from '@/lib/theme';
import { Busy, Button, Field, Notice, type } from '@/components/ui';
import { NativeSheet } from '@/components/NativeSheet';
import { ProseEditor } from '@/components/writing/ProseEditor';
import { ComicEditor } from '@/components/writing/ComicEditor';
import type { ChapterDraft, CreatorWork, UserProfile } from '@/shared/webTypes';

/** Full-screen chapter editor: the prose writing desk or the comic page board, by the work's format. */
export default function ChapterEditorRoute() {
  const { workId, draftId, number } = useLocalSearchParams<{ workId: string; draftId: string; number?: string }>();
  const { user, profile } = useSession();
  const room = useLoad(() => (user && workId ? writingRoom(workId, user.uid) : Promise.resolve(null)), `${workId}:${user?.uid}`);
  if (!user || !profile) return <Notice title="Sign in to write." action="Sign in" onAction={() => router.push('/auth')} />;
  if (room.loading && !room.data) return <Busy />;
  if (room.error || !room.data || !draftId) return <Notice title="This chapter couldn’t open." detail={room.error} action="Back" onAction={() => router.back()} />;
  const { work, drafts, published } = room.data;
  const format = work.format === 'prose' || published?.format === 'prose' ? 'prose' : 'manga';
  const existing = drafts.find(d => d.id === draftId);
  const initial: ChapterDraft = existing ?? { id: draftId, chapterNumber: Math.max(1, Number(number) || 1), title: '', coinPrice: 0, images: [], ...(format === 'prose' ? { content: '' } : {}), savedAt: '' };
  return <>
    <Stack.Screen options={{ headerShown: false }} />
    <Desk key={`${user.uid}:${workId}:${draftId}`} uid={user.uid} profile={profile} work={work} initial={initial} format={format} canPublish={!!published} readOnly={work.creatorId !== user.uid} />
  </>;
}

function Desk({ uid, profile, work, initial, format, canPublish, readOnly }: { uid: string; profile: UserProfile; work: CreatorWork; initial: ChapterDraft; format: 'prose' | 'manga'; canPublish: boolean; readOnly: boolean }) {
  const c = useColors();
  const d = useChapterDraft({ uid, workId: work.id, initial, profile, format, readOnly });
  const [settings, setSettings] = useState(false);
  if (!d.ready) return <Busy />;
  const s = d.state, number = Number(s.number);
  const statusLine = d.error || d.status || (readOnly ? 'Staff preview · read only' : d.cloudSavedAt ? `Writing room copy saved ${new Date(d.cloudSavedAt).toLocaleString()}` : 'Not in your writing room yet · kept on this device');
  const problem = !s.title.trim() ? 'Give the chapter a title first (in chapter settings).' : !Number.isInteger(number) || number < 1 ? 'Set a valid chapter number in chapter settings.' : format === 'prose' ? (!s.body.trim() ? 'Write something first.' : null) : (!s.pages.length ? 'Add pages first.' : null);
  const save = async () => { if (!s.title.trim()) { setSettings(true); return; } await d.save(); };
  const publish = () => {
    if (!canPublish) { Alert.alert('Not yet', 'Publishing unlocks once this work is approved. Save drafts until then.'); return; }
    if (problem) { Alert.alert('Almost there', problem); if (!s.title.trim()) setSettings(true); return; }
    const detail = format === 'prose' ? `${countWords(s.body).toLocaleString()} words` : `${s.pages.length} pages`;
    Alert.alert(`Publish chapter ${number}?`, `${s.title} · ${detail}\nReaders on the app and website get it now, and your followers are notified.`, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Publish', onPress: () => { void d.save(true).then(ok => { if (ok) { Alert.alert('Your chapter is live', 'Readers on mobile and web can find it in your work.'); router.back(); } }); } },
    ]);
  };
  const close = () => {
    if (readOnly || d.cloudSavedAt || (!s.title.trim() && !s.body.trim() && !s.pages.length)) { router.back(); return; }
    Alert.alert('Save to your writing room?', 'It’s kept on this phone either way. Saving lets you continue on the website too.', [
      { text: 'Not now', onPress: () => router.back() },
      { text: 'Save', onPress: () => { void d.save().then(ok => { if (ok) router.back(); }); } },
    ]);
  };
  return <>
    {format === 'prose'
      ? <ProseEditor uid={uid} workId={work.id} chapterId={initial.id} workTitle={work.title} state={s} update={d.update} readOnly={readOnly} statusLine={statusLine} busy={d.busy} onSave={() => { void save(); }} onPublish={publish} onSettings={() => setSettings(true)} onClose={close} />
      : <ComicEditor workTitle={work.title} state={s} update={d.update} readOnly={readOnly} statusLine={d.busy ? d.status : d.error} busy={d.busy} onSave={() => { void save(); }} onStop={d.stop} onPublish={publish} onSettings={() => setSettings(true)} onClose={close} />}
    {settings ? <NativeSheet title="Chapter settings" close={() => setSettings(false)}>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ width: 95 }}><Field label="Chapter" value={s.number} onChangeText={v => d.update({ number: v.replace(/\D/g, '').slice(0, 5) })} keyboardType="number-pad" /></View>
          <View style={{ flex: 1 }}><Field label="Title" value={s.title} onChangeText={title => d.update({ title })} maxLength={150} autoFocus={!s.title} /></View>
        </View>
        {canPriceChapters(profile) && number > 5 ? <Field label="Chapter price · 0–15 coins" value={s.price} onChangeText={v => d.update({ price: v.replace(/\D/g, '').slice(0, 2) })} keyboardType="number-pad" /> : null}
        <Text style={type.small}>Chapters 1–5 are always free. Paid chapters need Creator, Publisher or staff verification.</Text>
        {!canPublish ? <Text style={[type.small, { color: c.gold }]}>This work is in review. Drafts stay private until it’s approved.</Text> : null}
        <Button title="Done" onPress={() => setSettings(false)} />
        {!readOnly ? <Button secondary title={canPublish ? 'Publish this chapter' : 'Publishing unlocks after approval'} disabled={!canPublish || d.busy} onPress={() => { setSettings(false); publish(); }} /> : null}
        <Text style={{ color: c.dim, fontFamily: f.body, fontSize: 11 }}>Chapter ID {initial.id.slice(0, 8)} · {format === 'prose' ? 'Prose' : 'Comic'}</Text>
      </View>
    </NativeSheet> : null}
  </>;
}
