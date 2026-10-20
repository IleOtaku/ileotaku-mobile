import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import {
  publishWritingDraft,
  saveWritingDraft,
  writingRoom,
  type ChapterInput,
} from '@/lib/creatorStudio';
import { uploadMessageAttachment } from '@/lib/messageMedia';
import {
  canPriceChapters,
  effectiveCreatorChapterPrice,
} from '@/shared/chapterPricing';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import type { ChapterDraft, UserProfile } from '@/shared/webTypes';
import { NativeSheet } from '@/components/NativeSheet';
import { MotionPressable } from '@/components/Motion';
import { Busy, Button, Field, Label, Notice, type } from '@/components/ui';
export default function WritingRoom() {
  const c = useColors();

  const { id } = useLocalSearchParams<{ id: string }>(),
    { user, profile } = useSession(),
    [draft, setDraft] = useState<ChapterDraft | null>(null),
    load = useLoad(
      () => (user ? writingRoom(id, user.uid) : Promise.resolve(null)),
      `${id}:${user?.uid}`,
    );
  if (!user || !profile)
    return (
      <Notice
        title="Your writing room is waiting."
        action="Sign in"
        onAction={() => router.push('/auth')}
      />
    );
  if (load.loading && !load.data) return <Busy />;
  if (load.error || !load.data)
    return (
      <Notice
        title="This writing room couldn’t open."
        detail={load.error}
        action="Try again"
        onAction={() => {
          void load.reload();
        }}
      />
    );
  const { work, drafts, published } = load.data,
    readOnly = work.creatorId !== user.uid,
    format =
      work.format === 'prose' || published?.format === 'prose'
        ? 'prose'
        : 'manga';
  function newDraft() {
    const chapterNumber =
      Math.max(
        published?.chapterCount ?? 0,
        ...drafts.map((draft) => draft.chapterNumber),
        0,
      ) + 1;
    setDraft({
      id: randomUUID(),
      chapterNumber,
      title: '',
      coinPrice: 0,
      images: [],
      ...(format === 'prose' ? { content: '' } : {}),
      savedAt: '',
    });
  }
  return (
    <ScrollView
      contentContainerStyle={{ padding: 24, paddingBottom: 60, gap: 22 }}
    >
      <Label>{readOnly ? 'STAFF PREVIEW' : 'YOUR WORK IN PROGRESS'}</Label>
      <Text style={type.title}>{work.title}</Text>
      <Text style={type.body}>{work.description}</Text>
      <Text style={[{ ...type.label, color: c.gold }, { color: published ? c.green : c.gold }]}>
        {published
          ? 'READY FOR NEW CHAPTERS'
          : 'IN REVIEW · DRAFTS STAY PRIVATE'}
      </Text>
      {!readOnly && <Button title="Draft a new chapter" onPress={newDraft} />}
      <Text style={type.heading}>Your private chapters</Text>
      {!drafts.length && (
        <Text style={type.body}>
          No cloud drafts yet. Start a chapter and save it to continue from any
          device.
        </Text>
      )}
      {drafts.map((chapter) => (
        <View
          key={chapter.id}
          style={{
            padding: 20,
            borderRadius: 20,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
            gap: 12,
          }}
        >
          <Text style={type.heading}>
            {chapter.chapterNumber}. {chapter.title}
          </Text>
          <Text style={type.small}>
            {chapter.content
              ? `${chapter.wordCount ?? chapter.content.trim().split(/\s+/).length} words`
              : `${chapter.images?.length ?? 0} pages`}{' '}
            · saved {new Date(chapter.savedAt).toLocaleDateString()}
          </Text>
          <Button
            secondary
            title={readOnly ? 'Preview chapter' : 'Keep creating'}
            onPress={() => setDraft(chapter)}
          />
        </View>
      ))}
      {published && (
        <Button
          secondary
          title="Open public work"
          onPress={() =>
            router.push({ pathname: '/work/[id]', params: { id } })
          }
        />
      )}
      {draft && (
        <ChapterEditor
          key={`${user.uid}:${id}:${draft.id}`}
          uid={user.uid}
          profile={profile}
          workId={id}
          initial={draft}
          format={format}
          canPublish={!!published}
          readOnly={readOnly}
          close={() => {
            setDraft(null);
            void load.reload();
          }}
        />
      )}
    </ScrollView>
  );
}
interface Page {
  uri: string;
  url?: string;
  name: string;
  mimeType: string;
}
function ChapterEditor({
  uid,
  profile,
  workId,
  initial,
  format,
  canPublish,
  readOnly,
  close,
}: {
  uid: string;
  profile: UserProfile;
  workId: string;
  initial: ChapterDraft;
  format: 'prose' | 'manga';
  canPublish: boolean;
  readOnly: boolean;
  close: () => void;
}) {
  const c = useColors();

  const [title, setTitle] = useState(initial.title),
    [body, setBody] = useState(initial.content || ''),
    [number, setNumber] = useState(String(initial.chapterNumber)),
    [price, setPrice] = useState(String(initial.coinPrice)),
    [pages, setPages] = useState<Page[]>(
      (initial.images ?? []).map((uri) => ({
        uri,
        url: uri,
        name: 'page.jpg',
        mimeType: 'image/jpeg',
      })),
    ),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(''),
    [error, setError] = useState(''),
    controller = useRef<AbortController | null>(null),
    lock = useRef(false);
  const key = `ileotaku:writing:v1:${uid}:${workId}:${initial.id}`;
  useEffect(() => {
    let current = true;
    void AsyncStorage.getItem(key)
      .then((value) => {
        if (current && value && !readOnly) {
          try {
            const saved = JSON.parse(value);
            if (saved.updatedAt > Date.parse(initial.savedAt || '1970-01-01')) {
              if (typeof saved.title === 'string') setTitle(saved.title);
              if (typeof saved.body === 'string') setBody(saved.body);
              if (typeof saved.number === 'string') setNumber(saved.number);
              if (typeof saved.price === 'string') setPrice(saved.price);
              if (Array.isArray(saved.pages)) setPages(saved.pages);
            }
          } catch {}
        }
        if (current) setReady(true);
      })
      .catch(() => {
        if (current) setReady(true);
      });
    return () => {
      current = false;
      controller.current?.abort();
    };
  }, [key, initial.savedAt, readOnly]);
  useEffect(() => {
    if (!ready || readOnly || busy) return;
    const timer = setTimeout(() => {
      void AsyncStorage.setItem(
        key,
        JSON.stringify({
          title,
          body,
          number,
          price,
          pages,
          updatedAt: Date.now(),
        }),
      ).catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [key, title, body, number, price, pages, ready, readOnly, busy]);
  async function prepare(): Promise<ChapterInput> {
    const images: string[] = [];
    controller.current = new AbortController();
    for (let index = 0; index < pages.length; index++) {
      const page = pages[index]!;
      if (page.url) {
        images.push(page.url);
        continue;
      }
      const result = await uploadMessageAttachment(
        uid,
        'feed',
        { ...page, kind: 'image' },
        false,
        controller.current.signal,
        (progress) =>
          setStatus(`Page ${index + 1}/${pages.length} · ${progress}%`),
      );
      if (!result.mediaUrl) throw Error('This page couldn’t upload.');
      images.push(result.mediaUrl);
      setPages((previous) =>
        previous.map((entry, i) =>
          i === index ? { ...entry, url: result.mediaUrl } : entry,
        ),
      );
    }
    return {
      chapterNumber: Number(number),
      title: title.trim(),
      coinPrice: effectiveCreatorChapterPrice(
        Number(number),
        Number(price),
        profile,
      ),
      images,
      ...(format === 'prose' ? { content: body } : {}),
    };
  }
  async function save(publish = false) {
    if (lock.current || readOnly) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const input = await prepare();
      if (publish) {
        setStatus('Publishing chapter…');
        await publishWritingDraft(uid, workId, initial.id, input);
        await AsyncStorage.removeItem(key);
        Alert.alert(
          'Your chapter is live',
          'Readers on mobile and web can find it in your work.',
        );
        close();
      } else {
        setStatus('Saving to your shared writing room…');
        await saveWritingDraft(uid, workId, initial.id, input);
        setStatus('Saved to your writing room. Continue here or on the web.');
      }
    } catch (e) {
      setError(readableError(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function importText() {
    try {
      const selected = await DocumentPicker.getDocumentAsync({
        type: ['text/plain', 'text/markdown'],
        copyToCacheDirectory: true,
      });
      const asset = selected.canceled ? null : selected.assets[0];
      if (asset) {
        const file = new File(asset.uri);
        if (file.size > 800000) throw Error('Import a text file under 800 KB.');
        const text = await file.text();
        if (text.length > 200000)
          throw Error('A chapter can contain up to 200,000 characters.');
        setBody(text);
      }
    } catch (e) {
      setError(readableError(e));
    }
  }
  async function addPages() {
    try {
      const selection = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: 100 - pages.length,
        quality: 1,
      });
      if (!selection.canceled)
        setPages((previous) =>
          [
            ...previous,
            ...selection.assets.map((asset) => ({
              uri: asset.uri,
              name: asset.fileName || 'page.jpg',
              mimeType: asset.mimeType || 'image/jpeg',
            })),
          ].slice(0, 100),
        );
    } catch (e) {
      setError(readableError(e));
    }
  }
  function move(index: number, offset: number) {
    setPages((previous) => {
      const result = [...previous],
        target = index + offset;
      if (target < 0 || target >= result.length) return result;
      [result[index], result[target]] = [result[target]!, result[index]!];
      return result;
    });
  }
  return (
    <NativeSheet
      title={readOnly ? 'Chapter preview' : 'Let the world come alive'}
      close={busy ? () => {} : close}
    >
      {!ready ? (
        <Busy />
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ width: 95 }}>
              <Field
                label="Chapter"
                value={number}
                onChangeText={setNumber}
                keyboardType="number-pad"
                editable={!readOnly && !busy}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Title"
                value={title}
                onChangeText={setTitle}
                maxLength={150}
                editable={!readOnly && !busy}
              />
            </View>
          </View>
          {format === 'prose' ? (
            <>
              <Field
                label="Your chapter"
                value={body}
                onChangeText={setBody}
                multiline
                maxLength={200000}
                editable={!readOnly && !busy}
                placeholder="It began with…"
                style={{
                  minHeight: 300,
                  textAlignVertical: 'top',
                  fontSize: 16,
                  lineHeight: 28,
                }}
              />
              <Text style={type.small}>
                {body.trim()
                  ? body.trim().split(/\s+/).length.toLocaleString()
                  : 0}{' '}
                words ·{' '}
                {readOnly
                  ? 'Read only'
                  : 'Draft saves on this device as you write'}
              </Text>
              {!readOnly && (
                <Button
                  secondary
                  title="Import a text / Markdown draft"
                  disabled={busy}
                  onPress={() => {
                    void importText();
                  }}
                />
              )}
            </>
          ) : (
            <View style={{ gap: 16 }}>
              {pages.map((page, index) => (
                <View key={`${page.uri}:${index}`} style={{ gap: 8 }}>
                  <Image
                    source={page.uri}
                    contentFit="contain"
                    style={{ height: 250, borderRadius: 16 }}
                  />
                  <Text style={type.small}>Page {index + 1}</Text>
                  {!readOnly && (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Button
                        secondary
                        title="Move up"
                        disabled={busy || !index}
                        onPress={() => move(index, -1)}
                      />
                      <Button
                        secondary
                        title="Move down"
                        disabled={busy || index === pages.length - 1}
                        onPress={() => move(index, 1)}
                      />
                      <MotionPressable
                        accessibilityLabel={`Remove page ${index + 1}`}
                        disabled={busy}
                        onPress={() =>
                          setPages((previous) =>
                            previous.filter((_, i) => i !== index),
                          )
                        }
                      >
                        <Text style={{ color: c.danger, padding: 14 }}>×</Text>
                      </MotionPressable>
                    </View>
                  )}
                </View>
              ))}
              {!readOnly && (
                <Button
                  secondary
                  title={`Add comic pages · ${pages.length}/100`}
                  disabled={busy || pages.length >= 100}
                  onPress={() => {
                    void addPages();
                  }}
                />
              )}
            </View>
          )}
          {!readOnly && (
            <>
              {canPriceChapters(profile) && Number(number) > 5 && (
                <Field
                  label="Chapter price · 0–15 coins"
                  value={price}
                  onChangeText={setPrice}
                  keyboardType="number-pad"
                  editable={!busy}
                />
              )}
              <Text style={type.small}>
                Chapters 1–5 are always free. Paid chapters require Creator,
                Publisher or staff verification.
              </Text>
              {error && (
                <Text accessibilityRole="alert" style={{ color: c.danger }}>
                  {error}
                </Text>
              )}
              {status && (
                <Text style={[type.small, { color: c.gold }]}>{status}</Text>
              )}
              <Button
                title="Save private chapter draft"
                loading={busy}
                disabled={!title.trim()}
                onPress={() => {
                  void save();
                }}
              />
              <Button
                secondary
                title={
                  canPublish
                    ? 'Publish this chapter'
                    : 'Publishing unlocks after work approval'
                }
                disabled={
                  busy ||
                  !canPublish ||
                  !title.trim() ||
                  (format === 'prose' ? !body.trim() : !pages.length)
                }
                onPress={() =>
                  Alert.alert(
                    'Publish this chapter?',
                    `${title}\nIt will be available to readers on mobile and web.`,
                    [
                      { text: 'Keep drafting', style: 'cancel' },
                      {
                        text: 'Publish',
                        onPress: () => {
                          void save(true);
                        },
                      },
                    ],
                  )
                }
              />
            </>
          )}
        </>
      )}
    </NativeSheet>
  );
}
