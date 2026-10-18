import { Image } from 'expo-image';

/** The original IleOtaku manga-eye favicon, shared with the website. */
export function BrandMark({ size = 40 }: { size?: number }) {
  return <Image source={require('../../assets/brand-source.png')} accessible={false} importantForAccessibility="no" contentFit="contain" style={{ width: size, height: size }} />;
}
