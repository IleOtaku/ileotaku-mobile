import type { ViewChoice } from '@/lib/viewControls';
import { ViewControls } from './ViewControls';
import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/lib/theme';
import type { MessageAttachment } from '@/lib/messageMedia';
import { FeedVideo } from '../FeedVideo';
import { VoicePlayer } from './VoicePlayer';
import { Button, Field, type } from '../ui';
export function AttachmentPreview({
  attachment,
  caption,
  setCaption,
  viewSettings,
  setViewSettings,
  platinum,
  busy,
  progress,
  send,
}: {
  attachment: MessageAttachment;
  caption: string;
  setCaption: (text: string) => void;
  viewSettings: ViewChoice;
  setViewSettings: (value: ViewChoice) => void;
  platinum: boolean;
  busy: boolean;
  progress: number;
  send: () => void;
}) {
  const c = useColors();

  return (
    <View style={{ gap: 18 }}>
      {attachment.kind === 'image' ? (
        <Image
          source={attachment.uri}
          contentFit="contain"
          style={{ height: 240, borderRadius: 20 }}
        />
      ) : attachment.kind === 'video' ? (
        <View style={{ height: 300, overflow: 'hidden', borderRadius: 20 }}>
          <FeedVideo url={attachment.uri} active muted={false} />
        </View>
      ) : attachment.kind === 'voice' ? (
        <VoicePlayer
          uri={attachment.uri}
          waveform={attachment.waveform}
          duration={attachment.duration}
        />
      ) : (
        <View
          style={{
            padding: 20,
            backgroundColor: c.raised,
            borderRadius: 20,
            flexDirection: 'row',
            gap: 14,
            alignItems: 'center',
          }}
        >
          <Ionicons name="document-attach-outline" color={c.gold} size={35} />
          <Text style={[type.body, { flex: 1 }]}>{attachment.name}</Text>
        </View>
      )}
      <Field
        label="Add a caption"
        value={caption}
        onChangeText={setCaption}
        placeholder="Say something about this moment…"
        maxLength={10000}
        multiline
        editable={!busy}
      />
      {platinum && ['image', 'video', 'voice'].includes(attachment.kind) && <ViewControls value={viewSettings} choose={setViewSettings} disabled={busy} />}
      <Text style={type.small}>
        {busy
          ? `Preparing your moment · ${progress}%`
          : viewSettings
            ? 'Sent through protected storage with your chosen view controls.'
            : 'You choose when to send. Add a caption, or let it speak.'}
      </Text>
      <Button
        title={busy ? `Sending · ${progress}%` : 'Send this moment'}
        loading={busy}
        onPress={send}
      />
    </View>
  );
}
