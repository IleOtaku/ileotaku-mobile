import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  DeviceEventEmitter,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { useSession } from '@/providers/Session';
import { uploadMessageAttachment } from '@/lib/messageMedia';
import { getWork } from '@/lib/data';
import { useLoad } from '@/hooks/useLoad';
import { publishMoment, type MomentDraft } from '@/lib/feedActions';
import { CLIP_PUBLISHED } from '@/lib/studioEvents';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { BrandMark } from '@/components/BrandMark';
import { MotionPressable } from '@/components/Motion';
import { Busy, Button, Field, Label, Notice, type } from '@/components/ui';
interface Photo {
  uri: string;
  name: string;
  mimeType: string;
  url?: string;
}
export default function Compose() {
  const { user } = useSession(), { seriesId } = useLocalSearchParams<{ seriesId?: string }>();
  return <ComposeScreen key={`${user?.uid ?? 'guest'}:${seriesId}`} seriesId={seriesId} />;
}
function ComposeScreen({ seriesId }: { seriesId?: string }) {
  const c = useColors();

  const { user, profile } = useSession(),
    [draft, setDraft] = useState<MomentDraft>({
      id: randomUUID(),
      content: '',
      type: seriesId ? 'fanart' : 'update',
      ...(seriesId ? { taggedSeriesId: seriesId } : {}),
      images: [],
      options: ['', ''],
      pollHours: 24,
    }),
    [photos, setPhotos] = useState<Photo[]>([]),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(''),
    [error, setError] = useState(''),
    controller = useRef<AbortController | null>(null),
    lock = useRef(false);
  const key = `ileotaku:moment-draft:v1:${user?.uid}${seriesId ? ':' + seriesId : ''}`;
  const taggedWork = useLoad(() => seriesId ? getWork(seriesId) : Promise.resolve(null), seriesId || 'untagged');
  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem(key)
      .then((value) => {
        if (!alive) return;
        if (value) {
          try {
            const saved = JSON.parse(value);
            if (
              typeof saved.draft?.id === 'string' &&
              typeof saved.draft?.content === 'string' &&
              ['update', 'fanart', 'poll'].includes(saved.draft.type) &&
              Array.isArray(saved.draft.options)
            ) {
              setDraft({ ...saved.draft, ...(seriesId ? { type: 'fanart', taggedSeriesId: seriesId } : {}) });
              setPhotos(
                Array.isArray(saved.photos) ? saved.photos.slice(0, 4) : [],
              );
            }
          } catch {}
        }
        setReady(true);
      })
      .catch(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
      controller.current?.abort();
    };
  }, [key, seriesId]);
  useEffect(() => {
    if (!ready || busy) return;
    const timer = setTimeout(() => {
      void AsyncStorage.setItem(key, JSON.stringify({ draft, photos })).catch(
        () => {},
      );
    }, 450);
    return () => clearTimeout(timer);
  }, [draft, photos, ready, busy, key]);
  async function pick() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: Math.max(1, 4 - photos.length),
        quality: 1,
      });
      if (!result.canceled)
        setPhotos((previous) =>
          [
            ...previous,
            ...result.assets.map((asset) => ({
              uri: asset.uri,
              name: asset.fileName || 'photo.jpg',
              mimeType: asset.mimeType || 'image/jpeg',
            })),
          ].slice(0, 4),
        );
    } catch (e) {
      setError(readableError(e));
    }
  }
  async function publish() {
    if (!user || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    controller.current = new AbortController();
    try {
      const uploaded: string[] = [];
      for (let index = 0; index < photos.length; index++) {
        const photo = photos[index]!;
        if (photo.url) {
          uploaded.push(photo.url);
          continue;
        }
        const result = await uploadMessageAttachment(
          user.uid,
          'feed',
          { ...photo, kind: 'image' },
          false,
          controller.current.signal,
          (value) =>
            setProgress(`Photo ${index + 1}/${photos.length} · ${value}%`),
        );
        if (!result.mediaUrl) throw Error('This photo couldn’t upload.');
        uploaded.push(result.mediaUrl);
        setPhotos((previous) =>
          previous.map((entry, i) =>
            i === index ? { ...entry, url: result.mediaUrl } : entry,
          ),
        );
      }
      setProgress('Publishing your moment…');
      await publishMoment(user.uid, {
        ...draft,
        images: draft.type === 'poll' ? [] : uploaded,
      });
      await AsyncStorage.removeItem(key);
      DeviceEventEmitter.emit(CLIP_PUBLISHED, user.uid);
      router.replace(seriesId ? { pathname: '/fan-art/[id]', params: { id: seriesId } } : '/(tabs)/feed');
    } catch (e) {
      setError(readableError(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (!user || !profile)
    return (
      <Notice
        title="Put your spark out there."
        detail="Sign in to share a thought, photo, poll or clip."
        action="Sign in"
        onAction={() => router.push('/auth')}
      />
    );
  if (!ready) return <Busy />;
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 24, gap: 23, paddingBottom: 60 }}
    >
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <BrandMark size={45} />
        <View style={{ flex: 1 }}>
          <Label>MADE BY YOU</Label>
          <Text style={type.title}>{seriesId ? 'A world, through your eyes.' : 'Make a moment.'}</Text>
        </View>
      </View>
      <Text style={type.body}>
        A thought, a work in progress, a question for your people. Your draft
        saves on this device.
      </Text>
      {seriesId && <Text style={type.body}>Fan art for {taggedWork.data?.title || 'this story'}</Text>}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {(
          [
            { value: 'update', label: 'Thought / photo' },
            { value: 'fanart', label: 'Fan art' },
            { value: 'poll', label: 'Poll' },
          ] as const
        ).map((option) => (
          <Button
            key={option.value}
            title={option.label}
            secondary={draft.type !== option.value}
            disabled={busy || !!seriesId}
            onPress={() =>
              setDraft((value) => ({ ...value, type: option.value }))
            }
          />
        ))}
      </View>
      <Field
        label={
          draft.type === 'poll' ? 'Ask your people' : 'What’s on your mind?'
        }
        value={draft.content}
        onChangeText={(content) => setDraft((value) => ({ ...value, content }))}
        multiline
        maxLength={500}
        editable={!busy}
        placeholder="Leave a little of yourself here…"
        style={{ minHeight: 155, textAlignVertical: 'top' }}
      />
      <Text style={[type.small, { textAlign: 'right' }]}>
        {draft.content.length} / 500
      </Text>
      {draft.type === 'poll' ? (
        <View style={{ gap: 13 }}>
          {draft.options.map((option, index) => (
            <View
              key={index}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
            >
              <View style={{ flex: 1 }}>
                <Field
                  label={`Answer ${index + 1}`}
                  value={option}
                  editable={!busy}
                  onChangeText={(text) =>
                    setDraft((value) => ({
                      ...value,
                      options: value.options.map((entry, i) =>
                        i === index ? text : entry,
                      ),
                    }))
                  }
                  maxLength={80}
                />
              </View>
              {draft.options.length > 2 && (
                <MotionPressable
                  accessibilityLabel={`Remove answer ${index + 1}`}
                  disabled={busy}
                  onPress={() =>
                    setDraft((value) => ({
                      ...value,
                      options: value.options.filter((_, i) => i !== index),
                    }))
                  }
                >
                  <Text style={{ color: c.danger, fontSize: 24, padding: 12 }}>
                    ×
                  </Text>
                </MotionPressable>
              )}
            </View>
          ))}
          {draft.options.length < 4 && (
            <Button
              secondary
              title="Add an answer"
              disabled={busy}
              onPress={() =>
                setDraft((value) => ({
                  ...value,
                  options: [...value.options, ''],
                }))
              }
            />
          )}
          <Label>POLL CLOSES AFTER</Label>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[1, 24, 168].map((hours) => (
              <Button
                key={hours}
                secondary={draft.pollHours !== hours}
                title={hours === 168 ? '7 days' : `${hours}h`}
                onPress={() =>
                  setDraft((value) => ({ ...value, pollHours: hours }))
                }
              />
            ))}
          </View>
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {photos.map((photo, index) => (
              <MotionPressable
                key={`${photo.uri}:${index}`}
                disabled={busy}
                accessibilityLabel={`Remove photo ${index + 1}`}
                onPress={() =>
                  setPhotos((value) => value.filter((_, i) => i !== index))
                }
              >
                <Image
                  source={photo.uri}
                  contentFit="cover"
                  style={{ width: 125, height: 150, borderRadius: 18 }}
                />
                <Text style={[type.small, { textAlign: 'center', padding: 6 }]}>
                  Remove ×
                </Text>
              </MotionPressable>
            ))}
          </View>
          <Button
            secondary
            title={`Add photos · ${photos.length}/4`}
            disabled={busy || photos.length >= 4}
            onPress={() => {
              void pick();
            }}
          />
          <Button
            secondary
            title="Edit a video in the Video Editor ↗"
            disabled={busy}
            onPress={() => router.push('/video-editor')}
          />
          <Button
            secondary
            title="Post a finished export (Clip Studio) ↗"
            disabled={busy}
            onPress={() => router.push('/studio')}
          />
        </>
      )}
      {error && (
        <Text accessibilityRole="alert" style={{ color: c.danger }}>
          {error}
        </Text>
      )}
      {busy && <Text style={type.small}>{progress}</Text>}
      <Button
        title="Publish your moment"
        loading={busy}
        disabled={
          !draft.content.trim() ||
          (draft.type === 'poll' &&
            draft.options.some((option) => !option.trim()))
        }
        onPress={() => {
          void publish();
        }}
      />
      <Button
        secondary
        title="Discard draft"
        disabled={busy}
        onPress={() =>
          Alert.alert(
            'Discard this draft?',
            'Your unpublished text and photo selection will be removed.',
            [
              { text: 'Keep writing', style: 'cancel' },
              {
                text: 'Discard',
                style: 'destructive',
                onPress: () => {
                  void AsyncStorage.removeItem(key);
                  router.back();
                },
              },
            ],
          )
        }
      />
    </ScrollView>
  );
}
