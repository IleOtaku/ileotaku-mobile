import { Share, ScrollView, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { doc, getDoc } from 'firebase/firestore';
import { firebase } from '@/lib/firebase';
import { useLoad } from '@/hooks/useLoad';
import { useSession } from '@/providers/Session';
import { Busy, Button, Notice, type } from '@/components/ui';
import { certificateLink, certificateOf } from '@/lib/certificate';
import type { CreatorWork } from '@/shared/webTypes';

const INK = '#2b2216', MUTED = '#5c4c30', GOLD = '#8a6d1f', RULE = '#b8860b';
const STRIPE = ['#c4622d', '#d4a843', '#3d6b4f'];

function Stripe({ reverse }: { reverse?: boolean }) {
  const colours = reverse ? [...STRIPE].reverse() : STRIPE;
  return <View style={{ flexDirection: 'row', height: 10 }}>{Array.from({ length: 12 }, (_, i) => <View key={i} style={{ flex: 1, backgroundColor: colours[i % 3] }} />)}</View>;
}

/** The website's printable copyright certificate (/creator/certificate/[certId]), for the work's owner. */
export default function Certificate() {
  const { workId } = useLocalSearchParams<{ workId: string }>(), { user } = useSession();
  const load = useLoad(async () => {
    if (!user || typeof workId !== 'string') return null;
    const snap = await getDoc(doc(firebase().db, 'creatorWorks', workId));
    if (!snap.exists() || (snap.data() as CreatorWork).creatorId !== user.uid) return null;
    return certificateOf(snap.data() as CreatorWork);
  }, `certificate:${user?.uid ?? ""}:${String(workId)}`);
  const cert = load.data;

  return <ScrollView style={{ flex: 1, backgroundColor: '#f4ecdc' }} contentContainerStyle={{ padding: 18, gap: 16, paddingBottom: 40 }}>
    <Stack.Screen options={{ title: 'Certificate' }} />
    {load.loading ? <Busy /> : !cert ? <Notice title={load.error ? 'Couldn’t open the certificate' : 'No certificate yet'} detail={load.error || 'A certificate is issued when the work is approved and published.'} /> : <>
      <View style={{ borderWidth: 3, borderColor: RULE, backgroundColor: '#fffaf0' }}>
        <Stripe />
        <View style={{ paddingHorizontal: 22, paddingVertical: 30, alignItems: 'center' }}>
          <Text style={{ fontSize: 12, letterSpacing: 4, color: GOLD }}>ÍLÉOTAKU</Text>
          <Text style={{ marginTop: 10, fontSize: 22, color: INK, textAlign: 'center', fontWeight: '600' }}>Certificate of Copyright Registration</Text>
          <View style={{ width: 80, height: 1, backgroundColor: RULE, marginTop: 14 }} />
          <Text style={{ marginTop: 22, fontSize: 13, color: MUTED }}>This certifies that the original work</Text>
          <Text style={{ marginTop: 6, fontSize: 20, color: INK, textAlign: 'center' }}>“{cert.title}”</Text>
          <Text style={{ marginTop: 14, fontSize: 13, color: MUTED }}>created and published by</Text>
          <Text style={{ marginTop: 6, fontSize: 17, color: INK, fontWeight: '600', textAlign: 'center' }}>{cert.authorName}</Text>
          <Text style={{ marginTop: 20, fontSize: 11, lineHeight: 17, color: MUTED, textAlign: 'center' }}>has been registered on the ÍléOtaku platform, confirming the author’s claim of original authorship and copyright ownership as of the date below.</Text>
          <View style={{ alignSelf: 'stretch', marginTop: 24, paddingVertical: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#b8860b66', gap: 14 }}>
            <View style={{ flexDirection: 'row', gap: 16 }}>
              <View style={{ flex: 1 }}><Text style={{ fontSize: 9, letterSpacing: 1, color: GOLD }}>REGISTRATION NUMBER</Text><Text selectable style={{ marginTop: 4, fontSize: 13, fontWeight: '600', color: INK }}>{cert.registrationNumber}</Text></View>
              <View style={{ flex: 1 }}><Text style={{ fontSize: 9, letterSpacing: 1, color: GOLD }}>DATE ISSUED</Text><Text style={{ marginTop: 4, fontSize: 13, fontWeight: '600', color: INK }}>{cert.issuedLabel}</Text></View>
            </View>
            <View><Text style={{ fontSize: 9, letterSpacing: 1, color: GOLD }}>CERTIFICATE ID</Text><Text selectable style={{ marginTop: 4, fontSize: 11, color: MUTED }}>{cert.certId}</Text></View>
          </View>
          <View style={{ marginTop: 24, width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: RULE, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 9, color: GOLD, textAlign: 'center' }}>PLATFORM{'\n'}SEAL</Text></View>
          <Text style={{ marginTop: 10, fontSize: 10, color: GOLD }}>Issued and held on record by ÍléOtaku</Text>
        </View>
        <Stripe reverse />
      </View>
      <Button title="Share certificate" onPress={() => { void Share.share({ message: `“${cert.title}” is registered on ÍléOtaku (${cert.registrationNumber}). ${certificateLink(cert.certId)}` }); }} />
      <Text style={[type.small, { color: MUTED, textAlign: 'center' }]}>Anyone with the link can view and print it on the website.</Text>
    </>}
  </ScrollView>;
}
