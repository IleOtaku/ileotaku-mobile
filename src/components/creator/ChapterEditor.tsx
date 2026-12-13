import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  publishWritingDraft,
  updateWritingChapter,
  saveWritingDraft,
  type ChapterInput,
} from '@/lib/creatorStudio';
import { keepWritingPage, restoreWritingPage } from '@/lib/writingRecovery';
import { uploadMessageAttachment } from '@/lib/messageMedia';
import {
  canPriceChapters,
  effectiveCreatorChapterPrice,
} from '@/shared/chapterPricing';
import { readableError } from '@/lib/policy';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProsePreview } from './ProsePreview';
import { ComicPreviewPage } from './ComicPreviewPage';
import { useColors, fonts as f } from '@/lib/theme';
import type { ChapterDraft, UserProfile } from '@/shared/webTypes';
import { MotionPressable } from '@/components/Motion';
import { Busy, Button, Field, Label, type } from '@/components/ui';
interface Recovery { title: string; body: string; number: string; price: string; pages: Page[]; updatedAt: number; baseContent?: string }
interface Page {
  uri: string;
  url?: string;
  name: string;
  mimeType: string;
  fileName?: string;
}
export function ChapterEditor({
  uid,
  profile,
  workId,
  initial,
  format,
  canPublish,
  readOnly,
  close,
  workTitle,
  occupiedNumbers,
  editingPublished = false,
}: {
  uid: string;
  profile: UserProfile;
  workId: string;
  initial: ChapterDraft;
  format: 'prose' | 'manga';
  canPublish: boolean;
  readOnly: boolean;
  close: () => void;
  workTitle: string;
  occupiedNumbers: number[];
  editingPublished?: boolean;
}) {
  const c = useColors();
  const [mode, setMode] = useState<'write' | 'preview'>('write'), [focus, setFocus] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null), selection = useRef({ start: 0, end: 0 });
  const latest = useRef(''), disk = useRef(Promise.resolve()), published = useRef(false);
  const fingerprint = JSON.stringify([initial.chapterNumber, initial.title, initial.content || '', initial.coinPrice, initial.images]);
  const baseContent = useRef(fingerprint);
  const [recovery, setRecovery] = useState<Recovery | null>(null);
  const [localStatus, setLocalStatus] = useState('Opening your draft…');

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
            const saved = JSON.parse(value) as Recovery;
            if (typeof saved.title === 'string' && typeof saved.body === 'string' && typeof saved.number === 'string' && typeof saved.price === 'string' && Array.isArray(saved.pages) && saved.pages.every(page => typeof page?.uri === 'string') && saved.updatedAt > Date.parse(initial.savedAt || '1970-01-01')) {
              if (initial.savedAt && saved.baseContent !== fingerprint) { setRecovery(saved); } else {
              if (typeof saved.title === 'string') setTitle(saved.title);
              if (typeof saved.body === 'string') setBody(saved.body);
              if (typeof saved.number === 'string') setNumber(saved.number);
              if (typeof saved.price === 'string') setPrice(saved.price);
              if (Array.isArray(saved.pages)) setPages(saved.pages.map((page: Page) => restoreWritingPage(uid, workId, initial.id, page)));
              }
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
  }, [key, initial.savedAt, initial.id, uid, workId, readOnly, fingerprint]);
  useEffect(() => {
    latest.current = JSON.stringify({ title, body, number, price, pages, updatedAt: Date.now() });
  }, [title, body, number, price, pages]);
  useEffect(() => {
    if (!ready || readOnly || busy || recovery) return;
    const timer = setTimeout(() => {
      disk.current = disk.current.catch(() => {}).then(() => published.current ? undefined : AsyncStorage.setItem(key, JSON.stringify({ ...JSON.parse(latest.current), baseContent: baseContent.current })));
      void disk.current.then(() => setLocalStatus('Saved on this device')).catch(() => setLocalStatus('Device save failed · save to your writing room'));
    }, 400);
    return () => clearTimeout(timer);
  }, [key, title, body, number, price, pages, ready, readOnly, busy, recovery]);
  useEffect(() => {
    if (!ready || readOnly || recovery) return;
    const flush = () => {
      disk.current = disk.current.catch(() => {}).then(() => published.current ? undefined : AsyncStorage.setItem(key, JSON.stringify({ ...JSON.parse(latest.current), baseContent: baseContent.current })));
      void disk.current.catch(() => {});
    };
    const state = AppState.addEventListener('change', value => { if (value !== 'active') flush(); });
    return () => { state.remove(); flush(); };
  }, [key, ready, readOnly, recovery]);
  function formatText(before: string, after = '', placeholder = 'your words') {
    const { start, end } = selection.current;
    const part = placeholder === '' ? '' : body.slice(start, end) || placeholder;
    setBody(body.slice(0, start) + before + part + after + body.slice(end));
    input.current?.focus();
  }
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
    if (lock.current || readOnly || recovery) return;
    if (occupiedNumbers.includes(Number(number))) { setError('That chapter number is already used. Choose another.'); return; }
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const input = await prepare();
      if (editingPublished) {
        setStatus('Updating your chapter…');
        await updateWritingChapter(uid, workId, initial.id, input);
        baseContent.current = JSON.stringify([input.chapterNumber, input.title, input.content || '', input.coinPrice, input.images]);
        setStatus('Changes are live on mobile and web.');
      } else if (publish) {
        setStatus('Publishing chapter…');
        await publishWritingDraft(uid, workId, initial.id, input);
        published.current = true;
        await disk.current.catch(() => {});
        await AsyncStorage.removeItem(key);
        Alert.alert(
          'Your chapter is live',
          'Readers on mobile and web can find it in your work.',
        );
        close();
      } else {
        setStatus('Saving to your shared writing room…');
        await saveWritingDraft(uid, workId, initial.id, input);
        baseContent.current = JSON.stringify([input.chapterNumber, input.title, input.content || '', input.coinPrice, input.images]);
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
      if (!selection.canceled) {
        const added = await Promise.all(selection.assets.map(asset => keepWritingPage(uid, workId, initial.id, {
          uri: asset.uri, name: asset.fileName || 'page.jpg', mimeType: asset.mimeType || 'image/jpeg',
        })));
        setPages(previous => [...previous, ...added].slice(0, 100));
      }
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
    <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={95}>
      <View style={{ paddingHorizontal: 22, paddingVertical: 12, gap: 12, borderBottomWidth: 1, borderColor: c.border }}>
        {!focus && <><Label>{format === 'prose' ? 'THE WRITING ROOM' : 'THE COMIC STUDIO'}</Label><Text numberOfLines={1} style={type.heading}>{workTitle}</Text></>}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Button title={format === 'prose' ? 'Write' : 'Pages'} secondary={mode !== 'write'} onPress={() => setMode('write')} /><Button title="Preview" secondary={mode !== 'preview'} onPress={() => setMode('preview')} /><MotionPressable accessibilityLabel={focus ? 'Show chapter tools' : 'Focus mode'} onPress={() => setFocus(!focus)} style={{ marginLeft: 'auto', minHeight: 48, padding: 12 }}><Text style={{ color: c.gold }}>{focus ? '↙' : '↗'}</Text></MotionPressable></View>
        <Text accessibilityLiveRegion="polite" style={type.small}>{busy ? status || 'Saving…' : readOnly ? 'Read-only preview' : localStatus} · {format === 'prose' ? `${body.trim() ? body.trim().split(/\s+/).length : 0} words` : `${pages.length} pages`}</Text>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 22, paddingBottom: 50, gap: 20 }}>
      {recovery && <View style={{ padding: 20, borderRadius: 18, gap: 12, backgroundColor: c.raised }}><Text style={type.heading}>Two versions of your chapter</Text><Text style={type.body}>This work changed in your writing room. Keep that version, or recover the edits stored on this phone.</Text><Button title="Recover device edits" onPress={() => { setTitle(recovery.title); setBody(recovery.body); setNumber(recovery.number); setPrice(recovery.price); setPages(recovery.pages.map(page => restoreWritingPage(uid, workId, initial.id, page))); setRecovery(null); }} /><Button secondary title="Keep writing-room version" onPress={() => setRecovery(null)} /></View>}
      {mode === 'preview' ? <>{format === 'prose' ? <ProsePreview title={title} content={body} /> : <View style={{ gap: 0 }}>{pages.length ? pages.map((page, index) => <ComicPreviewPage key={`${page.uri}:${index}`} uri={page.uri} number={index + 1} />) : <Text style={type.body}>Add pages to preview your chapter.</Text>}</View>}</> : <>
      {!ready ? (
        <Busy />
      ) : (
        <>
          {!focus && <View style={{ flexDirection: 'row', gap: 12 }}>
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
          </View>}
          {format === 'prose' ? (
            <>
              {!readOnly && <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{[{ label: 'Bold', before: '**', after: '**' }, { label: 'Italic', before: '*', after: '*' }, { label: 'Heading', before: '\n\n## ', after: '\n\n' }, { label: 'Scene break', before: '\n\n---\n\n', after: '', text: '' }].map(tool => <MotionPressable key={tool.label} disabled={busy} accessibilityLabel={`Insert ${tool.label.toLowerCase()}`} onPress={() => formatText(tool.before, tool.after, tool.text)} style={{ minHeight: 44, padding: 12, backgroundColor: c.raised, borderRadius: 12 }}><Text style={{ color: c.text, fontFamily: f.semibold }}>{tool.label}</Text></MotionPressable>)}</View>}
              <TextInput
                ref={input}
                accessibilityLabel="Your chapter"
                onSelectionChange={event => { selection.current = event.nativeEvent.selection; }}
                value={body}
                onChangeText={setBody}
                multiline
                maxLength={200000}
                editable={!readOnly && !busy}
                placeholder="It began with…"
                style={{
                  minHeight: 440,
                  color: c.text,
                  fontFamily: f.body,
                  backgroundColor: c.surface,
                  borderRadius: 18,
                  padding: 20,
                  textAlignVertical: 'top',
                  fontSize: 17,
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
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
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
                title={editingPublished ? "Save changes to live chapter" : "Save private chapter draft"}
                loading={busy}
                disabled={!title.trim()}
                onPress={() => {
                  void save();
                }}
              />
              {!editingPublished && <Button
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
              />}
            </>
          )}
        </>
      )}
    </>}
      </ScrollView>
    </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
