import { Text, type TextProps } from 'react-native';
import { router } from 'expo-router';
import { doc, getDoc } from 'firebase/firestore';
import { captionParts } from '@/lib/discovery';
import { firebase } from '@/lib/firebase';
import { useColors, fonts as f } from '@/lib/theme';

/** Opens a profile from an @handle, the same handle registry the web resolves. */
export async function openHandle(handle: string) {
  const row = await getDoc(doc(firebase().db, 'handles', handle.toLowerCase())).catch(() => null);
  const uid = row?.data()?.uid;
  if (typeof uid === 'string') router.push({ pathname: '/creator/[uid]', params: { uid } });
}

/** Caption text where #tags and @mentions can be tapped. */
export function RichCaption({ text, style, ...props }: TextProps & { text: string }) {
  const c = useColors();
  return <Text style={style} {...props}>{captionParts(text).map((part, i) => part.kind === 'text' ? part.value
    : <Text key={i} accessibilityRole="link" suppressHighlighting={false} onPress={() => { if (part.kind === 'tag') router.push({ pathname: '/tag/[tag]', params: { tag: part.value.toLowerCase() } }); else void openHandle(part.value); }} style={{ color: c.goldLight, fontFamily: f.semibold }}>{part.kind === 'tag' ? '#' : '@'}{part.value}</Text>)}</Text>;
}
