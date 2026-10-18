import { RTCView } from '@livekit/react-native-webrtc';
import type { StyleProp, ViewStyle } from 'react-native';
export function CallVideo({ url, mirror, style }: { url: string; mirror?: boolean; style?: StyleProp<ViewStyle> }) { return <RTCView streamURL={url} mirror={mirror} objectFit="cover" style={style} />; }
