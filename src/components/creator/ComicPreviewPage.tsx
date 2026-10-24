import { useState } from 'react';
import { Image } from 'expo-image';
export function ComicPreviewPage({ uri, number }: { uri: string; number: number }) {
  const [ratio, setRatio] = useState(0.7);
  return <Image source={uri} contentFit="contain" style={{ width: '100%', aspectRatio: ratio }} accessibilityLabel={`Page ${number}`} onLoad={event => { if (event.source.width && event.source.height) setRatio(event.source.width / event.source.height); }} />;
}
