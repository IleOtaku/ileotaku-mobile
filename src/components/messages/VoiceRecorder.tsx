import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, DeviceEventEmitter, Text, View } from 'react-native';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { File } from 'expo-file-system';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as c } from '@/lib/theme';
import { clock } from '@/lib/messagePresentation';
import { readableError } from '@/lib/policy';
import type { MessageAttachment } from '@/lib/messageMedia';
import { MotionPressable } from '../Motion';
import { Button, type } from '../ui';
export function VoiceRecorder({
  close,
  ready,
}: {
  close: () => void;
  ready: (attachment: MessageAttachment) => void;
}) {
  const recorder = useAudioRecorder({
      ...RecordingPresets.HIGH_QUALITY,
      isMeteringEnabled: true,
    }),
    status = useAudioRecorderState(recorder, 150),
    bars = useRef<number[]>([]),
    mounted = useRef(true),
    [starting, setStarting] = useState(false),
    [begun, setBegun] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    if (status.isRecording && typeof status.metering === 'number')
      bars.current.push(
        Math.max(8, Math.min(100, Math.pow(10, status.metering / 30) * 100)),
      );
  }, [status.metering, status.isRecording]);
  useEffect(() => {
    const event = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        void recorder
          .stop()
          .catch(() => {})
          .finally(close);
      }
    });
    return () => {
      mounted.current = false;
      event.remove();
      void recorder.stop().catch(() => {});
      void setAudioModeAsync({ allowsRecording: false });
    };
  }, [recorder, close]);
  useEffect(() => {
    if (status.durationMillis >= 120000 && status.isRecording) {
      void recorder
        .stop()
        .then(() =>
          setError('Two minute limit reached. Preview your recording below.'),
        );
    }
  }, [status.durationMillis, status.isRecording, recorder]);
  async function start() {
    DeviceEventEmitter.emit('ileotaku:voice-focus', 'recording');
    setStarting(true);
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted)
        throw Error(
          'Microphone access is needed to record a voice note. You can enable it in device settings.',
        );
      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
        shouldPlayInBackground: false,
      });
      await recorder.prepareToRecordAsync();
      if (!mounted.current) return;
      recorder.record();
      setBegun(true);
    } catch (e) {
      setError(readableError(e));
    } finally {
      if (mounted.current) setStarting(false);
    }
  }
  async function finish() {
    try {
      if (status.isRecording) await recorder.stop();
      const uri = recorder.uri;
      if (!uri || status.durationMillis < 500)
        throw Error('Record a little longer before previewing.');
      const samples = bars.current,
        step = Math.max(1, Math.floor(samples.length / 40));
      ready({
        uri,
        kind: 'voice',
        name: `voice-${Date.now()}.m4a`,
        mimeType: 'audio/mp4',
        duration: status.durationMillis / 1000,
        waveform: samples.filter((_, i) => i % step === 0).slice(0, 40),
      });
    } catch (e) {
      Alert.alert('Couldn’t prepare voice note', readableError(e));
    }
  }
  function discard() {
    void recorder
      .stop()
      .catch(() => {})
      .finally(() => {
        const uri = recorder.uri;
        if (uri) {
          try {
            const file = new File(uri);
            if (file.exists) file.delete();
          } catch {}
        }
        close();
      });
  }
  return (
    <View style={{ gap: 22, paddingBottom: 10, alignItems: 'center' }}>
      <View
        style={{
          width: 94,
          height: 94,
          borderRadius: 47,
          backgroundColor: status.isRecording ? '#f18e8320' : c.raised,
          justifyContent: 'center',
          alignItems: 'center',
          borderWidth: 1,
          borderColor: status.isRecording ? c.danger : c.border,
        }}
      >
        <Ionicons
          name="mic"
          color={status.isRecording ? c.danger : c.gold}
          size={38}
        />
      </View>
      <Text style={type.title}>{clock(status.durationMillis / 1000)}</Text>
      <Text style={[type.small, { textAlign: 'center' }]}>
        {error ||
          (status.isRecording
            ? 'Recording. Your voice, your moment.'
            : 'Record up to two minutes. Preview before sending.')}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 15 }}>
        <MotionPressable
          accessibilityLabel="Discard voice note"
          onPress={discard}
          style={{ padding: 14 }}
        >
          <Ionicons name="trash-outline" color={c.danger} size={25} />
        </MotionPressable>
        {begun ? (
          <Button
            title="Preview recording"
            onPress={() => {
              void finish();
            }}
          />
        ) : (
          <Button
            title="Start recording"
            loading={starting}
            onPress={() => {
              void start();
            }}
          />
        )}
      </View>
    </View>
  );
}
