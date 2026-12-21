import { exportableMessage, exportSharedMessage } from '@/lib/messageExport';
import { Alert, AppState, BackHandler, Modal, ScrollView, StyleSheet, Text, View, type ViewProps } from 'react-native';
import { VoicePlayer } from './VoicePlayer';
import { type ReactNode, useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { SafeAreaView } from 'react-native-safe-area-context';
import { openBrowserAsync } from 'expo-web-browser';
import { openPrivateMessage, openPrivateText } from '@/lib/messageMedia';
import {
  isMessageViewable,
  markViewOnceExpired,
  recordMessageView,
} from '@/lib/messages';
import { readableError, safeMediaUrl } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import type { DMMessage } from '@/shared/webTypes';
import { FeedVideo } from '../FeedVideo';
import { Busy, Button, type } from '../ui';
export function MediaViewer({
  message,
  uid,
  close,
}: {
  message: DMMessage;
  uid: string;
  close: () => void;
}) {
  const c = useColors();


  const [saving, setSaving] = useState(false);
  const [urls, setUrls] = useState<string[]>([]),
    [index, setIndex] = useState(0),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true),
    [words, setWords] = useState<string | null>(null);
  useEffect(() => {
    let mounted = true,
      consumed = false,
      serverDeadline = Infinity,
      expiry: ReturnType<typeof setTimeout> | undefined;
    const foreground = AppState.addEventListener('change', (value) => {
      if (value !== 'active') close();
    });
    void (async () => {
      try {
        if (
          message.viewSettings &&
          message.senderId !== uid &&
          !isMessageViewable(message, uid)
        )
          throw Error('This moment has expired.');
        if (message.privateText) {
          const opened = await openPrivateText(message.conversationId, message.id);
          consumed = true;
          if (opened.expiresAt) serverDeadline = Date.parse(opened.expiresAt);
          if (mounted) setWords(opened.text);
        } else if (message.privateMedia?.length) {
          const opened = await openPrivateMessage(
            message.conversationId,
            message.id,
          );
          consumed = true;
          serverDeadline =
            Date.now() + Math.max(1, opened.expiresInSeconds) * 1000;
          if (!mounted) return;
          setUrls(
            opened.urls.map(safeMediaUrl).filter((url): url is string => !!url),
          );
          expiry = setTimeout(
            close,
            Math.max(1, opened.expiresInSeconds) * 1000,
          );
        } else {
          if (message.viewSettings && message.senderId !== uid) {
            await recordMessageView(
              message.conversationId,
              message.id,
              uid,
              message,
            );
            consumed = true;
          }
          if (mounted)
            setUrls(
              (message.mediaUrls?.length
                ? message.mediaUrls
                : [message.mediaUrl]
              )
                .map(safeMediaUrl)
                .filter((url): url is string => !!url),
            );
        }
        const settings = message.viewSettings;
        const timedExpiry =
          settings?.mode === 'timed' && settings.deleteAfterMinutes
            ? (settings.firstOpenedAt
                ? Date.parse(settings.firstOpenedAt)
                : Date.now()) +
              settings.deleteAfterMinutes * 60000
            : Infinity;
        const conversationExpiry =
          !message.isKept && message.expiresAt
            ? Date.parse(message.expiresAt)
            : Infinity;
        const deadline = Math.min(
          serverDeadline,
          timedExpiry,
          conversationExpiry,
        );
        if (Number.isFinite(deadline)) {
          clearTimeout(expiry);
          expiry = setTimeout(
            close,
            Math.max(0, Math.min(2147483647, deadline - Date.now())),
          );
        }
      } catch (e) {
        if (mounted) setError(readableError(e));
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
      foreground.remove();
      clearTimeout(expiry);
      if (consumed && message.senderId !== uid)
        void markViewOnceExpired(message.conversationId, message.id, uid).catch(
          () => {},
        );
    };
  }, [message, uid, close]);
  const uri = urls[index];
  return (
    <ViewerShell protect={isProtectedMessage(message)} close={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#080705' }}>
        <View
          style={{
            padding: 18,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Text style={type.small}>
            {message.viewSettings
              ? 'PRIVATE MOMENT'
              : urls.length > 1
                ? `${index + 1} / ${urls.length}`
                : 'A SHARED MOMENT'}
          </Text>
          <Button secondary title="Done" onPress={close} />
        </View>
        {loading ? (
          <Busy />
        ) : words !== null && !error ? (
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 28 }}>
            <Text selectable={false} style={[type.body, { fontSize: 20, lineHeight: 30, textAlign: 'center' }]}>
              {words}
            </Text>
          </ScrollView>
        ) : error || !uri ? (
          <View style={{ padding: 30 }}>
            <Text style={type.body}>
              {error || 'This media is no longer available.'}
            </Text>
          </View>
        ) : message.mediaType === 'video' ? (
          <FeedVideo url={uri} active muted={false} />
        ) : message.mediaType === 'voice' ? (
          <View
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
          >
            <VoicePlayer
              uri={uri}
              duration={message.mediaDuration}
              waveform={message.mediaWaveform}
            />
          </View>
        ) : message.mediaType === 'file' ? (
          <View style={{ padding: 25, gap: 20 }}>
            <Text style={type.heading}>{message.mediaFileName}</Text>
            <Button
              title="Open file"
              onPress={() => {
                void openBrowserAsync(uri).catch((e) =>
                  setError(readableError(e)),
                );
              }}
            />
          </View>
        ) : (
          <Image
            source={uri}
            style={{ flex: 1 }}
            contentFit="contain"
            cachePolicy={message.viewSettings ? 'none' : 'disk'}
          />
        )}
        {urls.length > 1 && (
          <View style={{ flexDirection: 'row', gap: 16, padding: 20 }}>
            <Button
              secondary
              title="Previous"
              disabled={!index}
              onPress={() => setIndex((value) => value - 1)}
              style={{ flex: 1 }}
            />
            <Button
              secondary
              title="Next"
              disabled={index === urls.length - 1}
              onPress={() => setIndex((value) => value + 1)}
              style={{ flex: 1 }}
            />
          </View>
        )}
        {!loading && !!uri && exportableMessage(message, uid) && <View style={{ padding: 16, gap: 10 }}><Button secondary title={['image', 'video', 'gif'].includes(message.mediaType || '') ? 'Save to photos' : 'Save or share file'} loading={saving} onPress={() => { if (saving) return; setSaving(true); void exportSharedMessage(message, uid, uri, true).then(result => { if (result === 'gallery') Alert.alert('Saved to photos'); }).catch(error => Alert.alert('Media could not save', readableError(error))).finally(() => setSaving(false)); }} /></View>}
        {message.viewSettings && (
          <Text
            style={[
              type.small,
              { textAlign: 'center', padding: 18, color: c.gold },
            ]}
          >
            Closes when you leave the app.
          </Text>
        )}
      </SafeAreaView>
    </ViewerShell>
  );
}

/** View-once, timed and other private messages: no screenshots, no screen recording. */
export function isProtectedMessage(message: Pick<DMMessage, 'viewSettings' | 'privateMedia' | 'privateText'>) {
  return !!message.viewSettings || !!message.privateMedia?.length || !!message.privateText;
}

/**
 * Android draws a Modal in its own window, which the app's secure flag doesn't reach, so a
 * screenshot of a Modal still works. Protected messages open in the app's own window instead.
 */
function ViewerShell({ protect, close, children }: { protect: boolean; close: () => void; children: ReactNode }) {
  if (!protect) return <Modal animationType="fade" onRequestClose={close}>{children}</Modal>;
  return <SecureOverlay close={close}>{children}</SecureOverlay>;
}
function SecureOverlay({ close, children }: { close: () => void; children: ReactNode } & ViewProps) {
  usePreventScreenCapture('ileotaku-protected-viewer');
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => back.remove();
  }, [close]);
  return <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { zIndex: 1000, elevation: 1000, backgroundColor: '#080705' }]}>{children}</View>;
}
