import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, KeyboardAvoidingView, Platform, ScrollView, Switch, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { keepWritingPage, restoreWritingPage } from '@/lib/writingRecovery';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { randomUUID } from 'expo-crypto';
import { useSession } from '@/providers/Session';
import { creatorCanPublish, submitCreatorWork } from '@/lib/creatorStudio';
import { uploadMessageAttachment, type MessageAttachment } from '@/lib/messageMedia';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { Busy, Button, Field, Label, Notice, type } from '@/components/ui';
export default function NewWorkPage() {
  const { user, profile, loading } = useSession();
  if (loading) return <Busy />;
  if (!user || !creatorCanPublish(profile)) return <Notice title="Your creator account is required." action="Your profile" onAction={() => router.replace('/(tabs)/profile')} />;
  return <NewWork key={user.uid} uid={user.uid} />;
}
function NewWork({ uid }: { uid: string }) {
  const c = useColors();

  const [title, setTitle] = useState(''),
    [description, setDescription] = useState(''),
    [genres, setGenres] = useState(''),
    [format, setFormat] = useState<'prose' | 'manga'>('prose'),
    [cover, setCover] = useState<MessageAttachment | null>(null),
    [original, setOriginal] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [id, setId] = useState(randomUUID),
    [ready, setReady] = useState(false),
    [draftStatus, setDraftStatus] = useState(''),
    latest = useRef(''), published = useRef(false), disk = useRef(Promise.resolve()), lock = useRef(false), controller = useRef<AbortController | null>(null),
    coverUrl = useRef('');
  const draftKey = `ileotaku:new-work:v1:${uid}`;
  useEffect(() => {
    let current = true;
    void AsyncStorage.getItem(draftKey).then(raw => {
      if (!current || !raw) return;
      try {
        const value = JSON.parse(raw);
        if (typeof value.id !== 'string' || !/^[\w-]+$/.test(value.id)) return;
        setId(value.id);
        if (typeof value.title === 'string') setTitle(value.title);
        if (typeof value.description === 'string') setDescription(value.description);
        if (typeof value.genres === 'string') setGenres(value.genres);
        if (value.format === 'manga' || value.format === 'prose') setFormat(value.format);
        if (typeof value.cover?.uri === 'string') setCover({ ...restoreWritingPage(uid, '_new', value.id, value.cover), kind: 'image' });
        if (typeof value.coverUrl === 'string') coverUrl.current = value.coverUrl;
        setDraftStatus('Your draft has been restored.');
      } catch {}
    }).catch(() => {}).finally(() => { if (current) setReady(true); });
    return () => { current = false; controller.current?.abort(); };
  }, [draftKey, uid]);
  useEffect(() => { latest.current = JSON.stringify({ id, title, description, genres, format, cover, coverUrl: coverUrl.current }); }, [id, title, description, genres, format, cover, busy]);
  useEffect(() => {
    if (!ready) return;
    const save = () => { disk.current = disk.current.catch(() => {}).then(() => published.current ? undefined : AsyncStorage.setItem(draftKey, latest.current)); void disk.current.catch(() => {}); };
    const timer = setTimeout(save, 450), listener = AppState.addEventListener('change', state => { if (state !== 'active') save(); });
    return () => { clearTimeout(timer); listener.remove(); save(); };
  }, [ready, draftKey, title, description, genres, format, cover]);
  async function pick() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
      allowsEditing: true,
      aspect: [2, 3],
    });
    const asset = result.canceled ? null : result.assets[0];
    if (asset) {
      const stored = await keepWritingPage(uid, '_new', id, { uri: asset.uri, name: asset.fileName || 'cover.jpg', mimeType: asset.mimeType || 'image/jpeg' });
      setCover({
        ...stored,
        uri: stored.uri,
        name: asset.fileName || 'cover.jpg',
        mimeType: asset.mimeType || 'image/jpeg',
        kind: 'image',
      });
      coverUrl.current = '';
    }
  }
  async function submit() {
    if (!cover || lock.current) return;
    lock.current = true;
    controller.current = new AbortController();
    setBusy(true);
    setError('');
    try {
      if (!coverUrl.current) {
        const upload = await uploadMessageAttachment(
          uid,
          'covers',
          cover,
          false,
          controller.current.signal,
          () => {},
        );
        if (!upload.mediaUrl) throw Error('The cover couldn’t upload.');
        coverUrl.current = upload.mediaUrl;
      }
      controller.current.signal.throwIfAborted();
      await submitCreatorWork(uid, id, {
        title,
        description,
        genres: genres
          .split(',')
          .map((genre) => genre.trim())
          .filter(Boolean)
          .slice(0, 8),
        format,
        coverURL: coverUrl.current,
      });
      published.current = true;
      await disk.current.catch(() => {});
      await AsyncStorage.removeItem(draftKey);
      Alert.alert(
        'Your world is in review',
        'You can start drafting chapters while the team reviews your work.',
      );
      router.replace({ pathname: '/writing/[id]', params: { id } });
    } catch (e) {
      setError(readableError(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (!ready) return <Busy />;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 80 }}>
      <View style={{ gap: 10 }}><Label>CREATOR STUDIO · NEW WORK</Label><Text style={type.title}>A new world begins.</Text><Text style={type.body}>Choose your format, dress the cover, then step into your writing room.</Text></View>
      <Field
        editable={!busy}
        label="Work title"
        value={title}
        onChangeText={setTitle}
        maxLength={120}
      />
      <Field
        editable={!busy}
        label="Tell readers about it"
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={3000}
      />
      <Field
        editable={!busy}
        label="Genres, separated by commas"
        value={genres}
        onChangeText={setGenres}
        placeholder="Fantasy, adventure, romance…"
      />
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Button
          title="Prose / novel"
          disabled={busy}
          secondary={format !== 'prose'}
          onPress={() => setFormat('prose')}
        />
        <Button
          title="Comic / manga"
          disabled={busy}
          secondary={format !== 'manga'}
          onPress={() => setFormat('manga')}
        />
      </View>
      {cover && (
        <Image
          source={cover.uri}
          style={{
            height: 200,
            width: 135,
            borderRadius: 18,
            alignSelf: 'center',
          }}
        />
      )}
      <Button
        secondary
        title="Choose a cover"
        disabled={busy}
        onPress={() => {
          void pick().catch((error) => setError(readableError(error)));
        }}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={[type.small, { flex: 1 }]}>
          I created this work or have permission to publish it.
        </Text>
        <Switch
          accessibilityLabel="I own the rights to this work"
          disabled={busy}
          value={original}
          onValueChange={setOriginal}
          trackColor={{ true: c.gold }}
        />
      </View>
      <Text style={type.small}>{draftStatus || 'Your draft saves on this phone as you write.'}</Text>
      {error && (
        <Text accessibilityRole="alert" style={{ color: c.danger }}>
          {error}
        </Text>
      )}
      <Button
        title="Submit for review"
        loading={busy}
        disabled={
          !original ||
          !cover ||
          !title.trim() ||
          description.trim().length < 30 ||
          !genres.trim()
        }
        onPress={() => {
          void submit();
        }}
      />
    </ScrollView></KeyboardAvoidingView>
  );
}

