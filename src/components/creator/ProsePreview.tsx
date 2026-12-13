import { Text, View } from 'react-native';
import { useColors, fonts as f } from '@/lib/theme';

export function ProsePreview({ title, content }: { title: string; content: string }) {
  const c = useColors();
  return <View style={{ paddingVertical: 24, gap: 24 }}><Text style={{ color: c.gold, fontFamily: f.semibold, letterSpacing: 2, fontSize: 10 }}>READER PREVIEW</Text><Text style={{ color: c.text, fontFamily: f.title, fontSize: 30, lineHeight: 40 }}>{title || 'Untitled chapter'}</Text>
    {content.trim() ? content.trim().split(/\n\s*\n/).map((text, i) => {
      if (text.trim() === '---') return <Text key={i} style={{ color: c.gold, textAlign: 'center', marginVertical: 16 }}>✦  ✦  ✦</Text>;
      const heading = text.startsWith('## ');
      return <Text key={i} selectable style={{ color: c.text, fontFamily: heading ? f.title : f.body, fontSize: heading ? 23 : 17, lineHeight: 30 }}>{(heading ? text.slice(3) : text).split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, j) => part.startsWith('**') && part.endsWith('**') ? <Text key={j} style={{ fontFamily: f.semibold }}>{part.slice(2, -2)}</Text> : part.startsWith('*') && part.endsWith('*') ? <Text key={j} style={{ fontStyle: 'italic' }}>{part.slice(1, -1)}</Text> : part)}</Text>;
    }) : <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 17 }}>Your story will appear here as readers see it.</Text>}
  </View>;
}
