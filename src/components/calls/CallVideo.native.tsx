import { RTCView } from '@livekit/react-native-webrtc';
import type { StyleProp, ViewStyle } from 'react-native';
/** zOrder: 0 for the full-size remote video, 1 for the small self-view drawn on top of it (Android
 * renders each video on its own surface, so overlapping views need an explicit order). */
export function CallVideo({ url, mirror, zOrder, style }: { url: string; mirror?: boolean; zOrder?: number; style?: StyleProp<ViewStyle> }) { return <RTCView streamURL={url} mirror={mirror} zOrder={zOrder} objectFit="cover" style={style} />; }
