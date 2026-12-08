import { useRef, useState } from 'react';
import { Alert, ScrollView, Switch, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { randomUUID } from 'expo-crypto';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import {
  creatorCanPublish,
  creatorWorks,
  submitCreatorWork,
} from '@/lib/creatorStudio';
import {
  uploadMessageAttachment,
  type MessageAttachment,
} from '@/lib/messageMedia';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { BrandMark } from '@/components/BrandMark';
import { NativeSheet } from '@/components/NativeSheet';
import { Reveal } from '@/components/Motion';
import { Busy, Button, Field, Label, Notice, type } from '@/components/ui';
export default function CreatorStudio() {
  const c = useColors();

  const { user, profile } = useSession(),
    load = useLoad(
      () =>
        user && creatorCanPublish(profile)
          ? creatorWorks(user.uid)
          : Promise.resolve([]),
      `${user?.uid}:${profile?.creatorAccessRevoked}:${profile?.isCreator}`,
    ),
    [creating, setCreating] = useState(false);
  if (!user || !creatorCanPublish(profile))
    return (
      <Notice
        title="Your worlds start with you."
        detail="Activate a creator account from your profile to open your native writing studio."
        action="Your profile"
        onAction={() => router.push('/(tabs)/profile')}
      />
    );
  return (
    <ScrollView
      contentContainerStyle={{ padding: 24, paddingBottom: 60, gap: 23 }}
    >
      <Reveal><View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <BrandMark size={46} />
        <View>
          <Label>YOUR IMAGINATION, MADE REAL</Label>
          <Text style={type.title}>The writing room.</Text>
        </View>
      </View></Reveal>
      <Text style={type.body}>
        Start a world. Save a chapter. Share it when it’s ready. Your work and
        drafts stay connected across mobile and web.
      </Text>
      <Button title="Start a new work" onPress={() => setCreating(true)} />
      <Button secondary title="Create films & series · Animation Studio" onPress={() => router.push('/animation-studio')} />
      <Button secondary title="Earnings & payouts" onPress={() => router.push('/earnings')} />
      <Button secondary title="Insights" onPress={() => router.push('/insights')} />
      <Button secondary title="Make a flair pack" onPress={() => router.push('/pack-create')} />
      {load.loading ? (
        <Busy />
      ) : load.error ? (
        <Notice
          title="Your works couldn’t load."
          detail={load.error}
          action="Try again"
          onAction={() => {
            void load.reload();
          }}
        />
      ) : (
        load.data?.map((work) => (
          <View
            key={work.id}
            style={{
              borderRadius: 22,
              backgroundColor: c.surface,
              padding: 20,
              borderWidth: 1,
              borderColor: c.border,
              gap: 14,
            }}
          >
            <View style={{ flexDirection: 'row', gap: 15 }}>
              <Image
                source={work.coverURL}
                style={{ width: 68, height: 95, borderRadius: 14 }}
              />
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={type.heading}>{work.title}</Text>
                <Text
                  style={[
                    { ...type.label, color: c.gold },
                    { color: work.status === 'published' ? c.green : c.gold },
                  ]}
                >
                  {work.status.toUpperCase()}
                </Text>
                <Text style={type.small}>
                  {work.chapterCount ?? 0} chapters · {work.views ?? 0} reads
                </Text>
              </View>
            </View>
            {work.rejectionReason && (
              <Text style={[type.small, { color: c.danger }]}>
                {work.rejectionReason}
              </Text>
            )}
            <Button
              secondary
              title="Enter writing room"
              onPress={() =>
                router.push({
                  pathname: '/writing/[id]',
                  params: { id: work.id },
                })
              }
            />
            {work.status === 'published' && (
              <Button
                secondary
                title="View public work"
                onPress={() =>
                  router.push({
                    pathname: '/work/[id]',
                    params: { id: work.id },
                  })
                }
              />
            )}
          </View>
        ))
      )}
      {!load.loading && !load.data?.length && (
        <Text style={[type.body, { textAlign: 'center', padding: 25 }]}>
          Your first world is waiting to be written.
        </Text>
      )}
      {creating && (
        <NewWork
          uid={user.uid}
          close={() => setCreating(false)}
          done={() => {
            setCreating(false);
            void load.reload();
          }}
        />
      )}
    </ScrollView>
  );
}
function NewWork({
  uid,
  close,
  done,
}: {
  uid: string;
  close: () => void;
  done: () => void;
}) {
  const c = useColors();

  const [title, setTitle] = useState(''),
    [description, setDescription] = useState(''),
    [genres, setGenres] = useState(''),
    [format, setFormat] = useState<'prose' | 'manga'>('prose'),
    [cover, setCover] = useState<MessageAttachment | null>(null),
    [original, setOriginal] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [id] = useState(randomUUID),
    coverUrl = useRef('');
  async function pick() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
      allowsEditing: true,
      aspect: [2, 3],
    });
    const asset = result.canceled ? null : result.assets[0];
    if (asset) {
      setCover({
        uri: asset.uri,
        name: asset.fileName || 'cover.jpg',
        mimeType: asset.mimeType || 'image/jpeg',
        kind: 'image',
      });
      coverUrl.current = '';
    }
  }
  async function submit() {
    if (!cover) return;
    setBusy(true);
    try {
      if (!coverUrl.current) {
        const upload = await uploadMessageAttachment(
          uid,
          'covers',
          cover,
          false,
          new AbortController().signal,
          () => {},
        );
        if (!upload.mediaUrl) throw Error('The cover couldn’t upload.');
        coverUrl.current = upload.mediaUrl;
      }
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
      Alert.alert(
        'Your world is in review',
        'You can start drafting chapters while the team reviews your work.',
      );
      done();
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <NativeSheet title="A new world begins" close={busy ? () => {} : close}>
      <Field
        label="Work title"
        value={title}
        onChangeText={setTitle}
        maxLength={120}
      />
      <Field
        label="Tell readers about it"
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={3000}
      />
      <Field
        label="Genres, separated by commas"
        value={genres}
        onChangeText={setGenres}
        placeholder="Fantasy, adventure, romance…"
      />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button
          title="Prose / novel"
          secondary={format !== 'prose'}
          onPress={() => setFormat('prose')}
        />
        <Button
          title="Comic / manga"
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
          value={original}
          onValueChange={setOriginal}
          trackColor={{ true: c.gold }}
        />
      </View>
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
    </NativeSheet>
  );
}

