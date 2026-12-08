import { AuraFor } from './flair/Aura';
import { useFlair } from '@/lib/flair';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { firebase } from '@/lib/firebase';
import { safeMediaUrl } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { useSession } from '@/providers/Session';
import { Avatar } from './Avatar';
import { Button, type } from './ui';

/** Story discovery happens on tap, avoiding a separate live listener for every avatar. */
export function ProfileAvatar({ uid, name, uri, size = 36, radius = size / 2 }: { uid?: string; name: string; uri?: string | null; size?: number; radius?: number }) {
  const c = useColors(), { user } = useSession();
  // An aura is a circle, so a rounded-square picture inside it would poke through the ring.
  const round = !!useFlair(uid)?.auraOn, corner = round ? size / 2 : radius;
  const [open, setOpen] = useState<string | null>(null), busy = useRef(false), alive = useRef(true), identity = useRef(user?.uid);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useLayoutEffect(() => { identity.current = user?.uid; }, [user?.uid]);
  async function choose(event: GestureResponderEvent) {
    event.stopPropagation();
    if (busy.current) return;
    busy.current = true;
    const captured = user?.uid;
    try {
      let hasStory = false;
      if (uid && captured) {
        const result = await getDocs(query(collection(firebase().db, 'stories'), where('uid', '==', uid)));
        hasStory = result.docs.some(row => Date.parse(row.data().expiresAt) > Date.now());
      }
      if (!alive.current || captured !== identity.current) return;
      if (hasStory) Alert.alert(name, 'What would you like to see?', [
        { text: 'View story', onPress: () => router.push(`/stories/${uid}`) },
        ...(safeMediaUrl(uri) ? [{ text: 'View profile photo', onPress: () => setOpen(captured || 'guest') }] : []),
        { text: 'Cancel', style: 'cancel' },
      ]);
      else if (safeMediaUrl(uri)) setOpen(captured || 'guest');
    } catch {
      if (alive.current && captured === identity.current && safeMediaUrl(uri)) setOpen(captured || 'guest');
    } finally { busy.current = false; }
  }
  return <><Pressable accessibilityRole="button" accessibilityLabel={`View ${name}'s photo or story`} onPress={event => { void choose(event); }}><AuraFor uid={uid} size={size}><Avatar name={name} uri={uri} size={size} radius={corner} /></AuraFor></Pressable>
    {open === (user?.uid || 'guest') && <Modal animationType="fade" onRequestClose={() => setOpen(null)}><SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><View style={{ padding: 18, gap: 12, flexDirection: 'row', alignItems: 'center' }}><Text style={[type.heading, { flex: 1 }]}>{name}</Text><Button secondary title="Done" onPress={() => setOpen(null)} /></View><Image source={safeMediaUrl(uri)} contentFit="contain" style={{ flex: 1 }} /></SafeAreaView></Modal>}
  </>;
}
