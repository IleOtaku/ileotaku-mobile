import { useEffect, useRef, useState } from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import {
  createAnimation,
  animationDraftError,
  submitAnimationEpisode,
  type AnimationDraft,
} from '@/lib/animation';
import {
  uploadAnimationEpisode,
  validateAnimationVideo,
  type AnimationSource,
  type AnimationUpload,
} from '@/lib/animationMedia';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import type { AnimationSeries, RightsBasis } from '@/shared/animationTypes';
import { NativeSheet } from '../NativeSheet';
import { EpisodeCheck } from './EpisodeCheck';
import { blocking, type EpisodeFacts } from '@/lib/animationChecks';
import * as ImagePicker from 'expo-image-picker';
import { MotionPressable } from '../Motion';
import { Button, Field, Label, type } from '../ui';

const rights: { value: RightsBasis; label: string }[] = [
  { value: 'original', label: 'My original work' },
  { value: 'licensed', label: 'Written permission' },
  { value: 'cc-by', label: 'CC BY' },
  { value: 'cc-by-sa', label: 'CC BY-SA' },
  { value: 'public-domain', label: 'Public domain' },
];
function RightsConfirmation({
  value,
  change,
  disabled = false,
}: {
  value: boolean;
  change: (value: boolean) => void;
  disabled?: boolean;
}) {
  const c = useColors();

  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 12,
        alignItems: 'center',
        paddingVertical: 10,
      }}
    >
      <Text style={[type.small, { flex: 1 }]}>
        I own or have permission to publish the animation, voices, music and
        every other element.
      </Text>
      <Switch
        accessibilityLabel="Confirm distribution rights"
        value={value}
        disabled={disabled}
        onValueChange={change}
        trackColor={{ true: c.gold }}
      />
    </View>
  );
}
export function NewAnimation({
  uid,
  close,
}: {
  uid: string;
  close: () => void;
}) {
  const c = useColors();

  const [draft, setDraft] = useState<AnimationDraft>({
    title: '',
    synopsis: '',
    rightsBasis: 'original',
    rightsEvidenceUrl: '',
    attribution: '',
    license: '',
    licenseUrl: '',
    rightsAccepted: false,
  });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null),
    running = useRef(false);
  useEffect(() => () => pending.current?.abort(), []);
  const field = (
    key:
      | 'title'
      | 'synopsis'
      | 'rightsEvidenceUrl'
      | 'attribution'
      | 'license'
      | 'licenseUrl',
    label: string,
    maxLength: number,
    multiline = false,
  ) => (
    <Field
      key={key}
      label={label}
      value={draft[key]}
      editable={!busy}
      multiline={multiline}
      maxLength={maxLength}
      autoCapitalize={key.endsWith('Url') ? 'none' : 'sentences'}
      onChangeText={(value) =>
        setDraft((previous) => ({ ...previous, [key]: value }))
      }
      style={
        multiline ? { minHeight: 120, textAlignVertical: 'top' } : undefined
      }
    />
  );
  async function submit() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    const controller = new AbortController();
    pending.current = controller;
    try {
      const result = await createAnimation(uid, draft, controller.signal);
      if (controller.signal.aborted) return;
      close();
      router.push({
        pathname: '/animation-edit/[id]',
        params: { id: result.id },
      });
    } catch (e) {
      if (!controller.signal.aborted) setError(readableError(e));
    } finally {
      running.current = false;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <NativeSheet
      title="Bring a world to life"
      close={() => {
        if (!running.current) close();
      }}
    >
      <Text style={type.body}>
        Start your animated film or series. You can add episodes while the team
        reviews it.
      </Text>
      {field('title', 'Series title', 150)}
      {field('synopsis', 'The story so far', 3000, true)}
      <Label>YOUR DISTRIBUTION RIGHTS</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {rights.map((option) => (
          <MotionPressable
            key={option.value}
            disabled={busy}
            accessibilityState={{
              selected: draft.rightsBasis === option.value,
            }}
            onPress={() =>
              setDraft((previous) => ({
                ...previous,
                rightsBasis: option.value,
              }))
            }
            style={{
              backgroundColor:
                draft.rightsBasis === option.value ? c.gold : c.raised,
              borderRadius: 20,
              padding: 12,
            }}
          >
            <Text
              style={[
                type.small,
                { color: draft.rightsBasis === option.value ? c.bg : c.text },
              ]}
            >
              {option.label}
            </Text>
          </MotionPressable>
        ))}
      </View>
      {field(
        'rightsEvidenceUrl',
        'Portfolio, license or permission link (HTTPS)',
        1000,
      )}
      {field('attribution', 'Credits / attribution', 400)}
      {field('license', 'License name (optional)', 120)}
      {field('licenseUrl', 'License link (optional, HTTPS)', 1000)}
      <RightsConfirmation
        value={draft.rightsAccepted}
        disabled={busy}
        change={(value) =>
          setDraft((previous) => ({ ...previous, rightsAccepted: value }))
        }
      />
      {error && (
        <Text accessibilityRole="alert" style={{ color: c.danger }}>
          {error}
        </Text>
      )}
      <Button
        title="Submit series for review"
        disabled={!!animationDraftError(draft)}
        loading={busy}
        onPress={() => {
          void submit();
        }}
      />
    </NativeSheet>
  );
}

export function EpisodeUpload({
  uid,
  series,
  nextNumber,
  close,
  done,
}: {
  uid: string;
  series: AnimationSeries;
  nextNumber: number;
  close: () => void;
  done: () => void;
}) {
  const c = useColors();

  const [title, setTitle] = useState(''),
    [number, setNumber] = useState(String(nextNumber)),
    [source, setSource] = useState<AnimationSource | null>(null),
    [accepted, setAccepted] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'upload' | 'submit'>('idle'),
    [progress, setProgress] = useState(0),
    [error, setError] = useState('');
  const [uploaded, setUploaded] = useState<AnimationUpload | null>(null), [facts, setFacts] = useState<EpisodeFacts | null>(null);
  const pending = useRef<AbortController | null>(null),
    running = useRef(false);
  useEffect(() => () => pending.current?.abort(), []);
  const busy = phase !== 'idle',
    episodeNumber = Number(number);
  async function pick() {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['video/mp4', 'video/webm', 'video/quicktime'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    // The real readable file size is checked again immediately before upload.
    if (asset.size !== undefined)
      validateAnimationVideo(asset.name, asset.mimeType ?? '', asset.size);
    setSource({
      uri: asset.uri,
      name: asset.name,
      mimeType: asset.mimeType ?? '',
      size: asset.size,
    });
    setUploaded(null);
    setFacts(null);
    setProgress(0);
    setError('');
  }
  async function pickFromGallery() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsEditing: false });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    const name = asset.fileName || `episode.${asset.mimeType === 'video/quicktime' ? 'mov' : 'mp4'}`;
    if (asset.fileSize !== undefined) validateAnimationVideo(name, asset.mimeType ?? '', asset.fileSize);
    setSource({ uri: asset.uri, name, mimeType: asset.mimeType ?? '', size: asset.fileSize });
    setUploaded(null);
    setFacts(null);
    setProgress(0);
    setError('');
  }
  async function submit() {
    if (!source || running.current) return;
    running.current = true;
    setPhase('upload');
    setError('');
    const controller = new AbortController();
    pending.current = controller;
    try {
      const upload =
        uploaded ??
        (await uploadAnimationEpisode(
          uid,
          series.id,
          source,
          controller.signal,
          setProgress,
        ));
      if (controller.signal.aborted) return;
      setUploaded(upload);
      setPhase('submit');
      await submitAnimationEpisode(
        uid,
        {
          ...upload,
          seriesId: series.id,
          title,
          episodeNumber,
          rightsAccepted: accepted,
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      done();
      Alert.alert(
        'Episode sent for review',
        'Your episode will appear in the screening room after approval.',
      );
    } catch (e) {
      if (!controller.signal.aborted) setError(readableError(e));
    } finally {
      running.current = false;
      if (!controller.signal.aborted) setPhase('idle');
    }
  }
  function requestClose() {
    if (phase === 'submit') return;
    pending.current?.abort();
    close();
  }
  return (
    <NativeSheet title="Your next episode" close={requestClose}>
      <Label>{series.title.toUpperCase()}</Label>
      <Text style={type.body}>
        Import an exported MP4, MOV or WebM. Up to 500 MB and two hours.
      </Text>
      <Field
        label="Episode title"
        value={title}
        onChangeText={setTitle}
        maxLength={160}
        editable={!busy}
      />
      <Field
        label="Episode number"
        value={number}
        onChangeText={setNumber}
        keyboardType="number-pad"
        maxLength={5}
        editable={!busy}
      />
      {source && (
        <View style={{ gap: 6 }}>
          <EpisodeCheck key={source.uri} uri={source.uri} bytes={source.size} onFacts={setFacts} />
          <Text style={type.small} numberOfLines={1}>
            {source.name}{source.size ? ` · ${(source.size / 1024 / 1024).toFixed(1)} MB` : ''}{uploaded ? ' · uploaded' : ''}
          </Text>
        </View>
      )}
      <Button
        secondary
        title={source ? 'Choose another from Files' : 'Choose from Files'}
        disabled={busy}
        onPress={() => {
          void pick().catch((e) => setError(readableError(e)));
        }}
      />
      <Button
        secondary
        title="Choose from gallery"
        disabled={busy}
        onPress={() => {
          void pickFromGallery().catch((e) => setError(readableError(e)));
        }}
      />
      <RightsConfirmation
        value={accepted}
        change={setAccepted}
        disabled={busy}
      />
      {busy && (
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: progress }}
          style={{ gap: 9 }}
        >
          <View
            style={{
              height: 4,
              borderRadius: 4,
              backgroundColor: c.border,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: `${progress}%`,
                height: 4,
                backgroundColor: c.gold,
              }}
            />
          </View>
          <Text style={type.small}>
            {phase === 'upload'
              ? `Uploading · ${progress}%`
              : 'Verifying and submitting your episode…'}
          </Text>
        </View>
      )}
      {error && (
        <Text accessibilityRole="alert" style={{ color: c.danger }}>
          {error}
        </Text>
      )}
      <Button
        title={
          uploaded ? 'Submit uploaded episode' : 'Upload & submit for review'
        }
        loading={busy}
        disabled={
          !source ||
          blocking(facts) ||
          !accepted ||
          title.trim().length < 2 ||
          !Number.isInteger(episodeNumber) ||
          episodeNumber < 1 ||
          episodeNumber > 10000
        }
        onPress={() => {
          void submit();
        }}
      />
      {phase === 'upload' && (
        <Button secondary title="Cancel upload" onPress={requestClose} />
      )}
    </NativeSheet>
  );
}
