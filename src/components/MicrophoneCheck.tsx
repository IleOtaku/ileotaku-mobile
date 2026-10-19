import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { File } from 'expo-file-system';
import { VoiceRecorder } from './messages/VoiceRecorder';
import { VoicePlayer } from './messages/VoicePlayer';
import type { MessageAttachment } from '@/lib/messageMedia';
import { Button, type } from './ui';
export function MicrophoneCheck() {
  const [clip, setClip] = useState<MessageAttachment>();
  useEffect(() => () => { if (clip) { try { new File(clip.uri).delete(); } catch {} } }, [clip]);
  return <View style={{ gap: 14 }}><Text style={type.body}>Microphone check</Text><Text style={type.small}>Hold, speak, then release. Listen here before trying a voice note or call. This recording stays on your phone.</Text><VoiceRecorder ready={setClip} />{clip && <><VoicePlayer uri={clip.uri} duration={clip.duration} waveform={clip.waveform} /><Button secondary title="Discard test recording" onPress={() => setClip(undefined)} /></>}</View>;
}
