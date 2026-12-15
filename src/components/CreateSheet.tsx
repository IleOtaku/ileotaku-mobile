import { useEffect, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, type Href } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { api } from '@/lib/api';
import { creatorCanPublish } from '@/lib/creatorStudio';
import { readableError } from '@/lib/policy';
import { setWorldsOpen } from '@/lib/worlds';
import { useSession } from '@/providers/Session';
import { useColors, fonts as f } from '@/lib/theme';
import { MotionPressable } from './Motion';

type Icon = ComponentProps<typeof Ionicons>['name'];
type Option = { key: string; icon: Icon; title: string; detail: string; href?: Href; action?: () => void; accent: string };

/** Every way to make something, in one place: the tab bar's middle button opens this. */
export function CreateSheet({ open, close }: { open: boolean; close: () => void }) {
  const c = useColors(), insets = useSafeAreaInsets(), { user, profile } = useSession();
  const [busy, setBusy] = useState(false);
  // Feed videos pause while the sheet is up, the same way they did for the old launcher.
  useEffect(() => { setWorldsOpen(open); return () => setWorldsOpen(false); }, [open]);
  const creator = creatorCanPublish(profile);
  function go(href: Href) { close(); if (!user) router.push('/auth'); else router.push(href); }
  async function becomeCreator() {
    if (!user) { close(); router.push('/auth'); return; }
    if (profile?.creatorAccessRevoked) { Alert.alert('Creator access is restricted', 'Contact support from Help to appeal.'); return; }
    setBusy(true);
    try { await api('/api/creator/account', {}); close(); router.push('/creator-studio'); }
    catch (e) { Alert.alert('Couldn’t switch on creator tools', readableError(e)); }
    finally { setBusy(false); }
  }
  const options: Option[] = [
    { key: 'video', icon: 'videocam', title: 'Video', detail: 'Clips, music, text', href: '/video-editor', accent: '#eaa28a' },
    { key: 'post', icon: 'chatbox-ellipses', title: 'Moment', detail: 'Words, photos or a poll', href: '/compose', accent: c.goldLight },
    { key: 'story', icon: 'aperture', title: 'Story', detail: 'Gone in 24 hours', href: '/story-create', accent: '#bdb1e8' },
    creator
      ? { key: 'series', icon: 'book', title: 'Series', detail: 'Write or draw chapters', href: '/creator-studio', accent: '#a7c9b1' }
      : { key: 'series', icon: 'book', title: 'Series', detail: 'Turn on creator tools', action: () => { void becomeCreator(); }, accent: '#a7c9b1' },
    ...(creator ? [{ key: 'animation', icon: 'film' as const, title: 'Animation', detail: 'Films and episodes', href: '/animation-studio' as const, accent: '#8fc1e3' }] : []),
    { key: 'drafts', icon: 'albums', title: 'Drafts', detail: 'Pick up where you stopped', href: '/studio', accent: c.muted },
  ];
  return <Modal visible={open} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
    <Pressable accessibilityLabel="Close create" onPress={close} style={[StyleSheet.absoluteFill, { backgroundColor: '#000a' }]} />
    <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.border, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
      <View style={[styles.grabber, { backgroundColor: c.border }]} />
      <View style={styles.header}><Text accessibilityRole="header" style={{ fontFamily: f.title, fontSize: 20, color: c.text }}>Create</Text><MotionPressable accessibilityLabel="Close" onPress={close} style={styles.close}><Ionicons name="close" size={22} color={c.muted} /></MotionPressable></View>
      <View style={styles.grid}>
        {options.map(option => <MotionPressable key={option.key} accessibilityRole="button" accessibilityLabel={`${option.title}. ${option.detail}`} disabled={busy} onPress={() => { if (option.action) option.action(); else if (option.href) go(option.href); }} style={[styles.tile, { backgroundColor: c.raised, borderColor: c.border }]}>
          <View style={[styles.icon, { backgroundColor: option.accent + '1f' }]}>{busy && option.action ? <ActivityIndicator color={option.accent} /> : <Ionicons name={option.icon} size={22} color={option.accent} />}</View>
          <Text numberOfLines={1} style={{ fontFamily: f.semibold, fontSize: 13, color: c.text }}>{option.title}</Text>
          <Text numberOfLines={2} style={{ fontFamily: f.body, fontSize: 10.5, lineHeight: 14, color: c.muted, textAlign: 'center' }}>{option.detail}</Text>
        </MotionPressable>)}
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderBottomWidth: 0, paddingHorizontal: 18, paddingTop: 10, gap: 14, maxWidth: 620, alignSelf: 'center', width: '100%' },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexBasis: '31%', flexGrow: 1, minHeight: 112, borderRadius: 20, borderWidth: 1, padding: 12, alignItems: 'center', justifyContent: 'center', gap: 6 },
  icon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
