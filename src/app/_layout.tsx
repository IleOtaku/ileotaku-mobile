import { ThemeProvider } from '@/providers/Theme';
import { ReadingReminder } from '@/providers/Reminders';
import { SoundsProvider } from '@/providers/Sounds';
import { PushProvider } from '@/providers/Push';
import { CallingProvider } from '@/providers/Calling';
import { SocialProvider } from '@/providers/Social';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Syne_500Medium } from '@expo-google-fonts/syne/500Medium';
import { Syne_700Bold } from '@expo-google-fonts/syne/700Bold';
import { NotoSans_400Regular } from '@expo-google-fonts/noto-sans/400Regular';
import { NotoSans_600SemiBold } from '@expo-google-fonts/noto-sans/600SemiBold';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ExperienceProvider, useExperience } from '@/providers/Experience';
import { View } from 'react-native';
import { SessionProvider, useSession } from '@/providers/Session';
import { useColors } from '@/lib/theme';
import { Busy, Notice } from '@/components/ui';
import { firebaseReady } from '@/lib/config';
import { signOut } from 'firebase/auth';
import { firebase } from '@/lib/firebase';
import { BackAffordance } from '@/components/BackAffordance';
import { Onboarding } from '@/components/Onboarding';

function Navigation() {
  const c = useColors();

  const { profile } = useSession();
  const { reducedMotion } = useExperience();
  if (profile?.isBanned) return <Notice title="Account unavailable" detail="Contact IleOtaku support to appeal this account restriction." action="Sign out" onAction={() => { void signOut(firebase().auth); }} />;
  return <><Stack screenOptions={{ animation: reducedMotion ? 'none' : 'slide_from_right', header: () => <BackAffordance />, contentStyle: { backgroundColor: c.bg }, headerShadowVisible: false, animationDuration: 260 }}><Stack.Screen name="(tabs)" options={{ headerShown: false }} /><Stack.Screen name="auth" options={{ title: '', presentation: 'modal' }} /><Stack.Screen name="work/[id]" options={{ title: 'Discover' }} /><Stack.Screen name="read/[workId]/[chapterId]" options={{ title: 'Reading' }} /><Stack.Screen name="settings" options={{ title: 'Make yourself at home' }} /><Stack.Screen name="creator/[uid]" options={{ title: 'Creator' }} /><Stack.Screen name="saved" options={{ title: 'Saved moments' }} /><Stack.Screen name="studio" options={{ title: 'Clip Studio' }} /><Stack.Screen name="invite/[code]" options={{ title: 'Join a circle' }} /><Stack.Screen name="calls" options={{ title: "Your calls" }} /><Stack.Screen name="chat-media/[id]" options={{ title: "Shared moments" }} /><Stack.Screen name="story-create" options={{ title: "Your story" }} /><Stack.Screen name="stories/[uid]" options={{ headerShown: false }} /><Stack.Screen name="messages" options={{ headerShown: false }} /><Stack.Screen name="chat/[id]" options={{ headerShown: false }} /><Stack.Screen name="admin" options={{ headerShown: false }} /><Stack.Screen name="creator-studio" options={{ title: 'Your writing room' }} /><Stack.Screen name="animations" options={{ title: 'The screening room' }} /><Stack.Screen name="animation/[id]" options={{ title: 'Now showing' }} /><Stack.Screen name="animation-studio" options={{ title: 'Animation Studio', animation: reducedMotion ? 'none' : 'fade_from_bottom' }} /><Stack.Screen name="animation-edit/[id]" options={{ title: 'Your animation' }} /><Stack.Screen name="writing/[id]" options={{ title: 'Writing room' }} /><Stack.Screen name="chapter-editor" options={{ headerShown: false, animation: reducedMotion ? 'none' : 'fade_from_bottom' }} /><Stack.Screen name="compose" options={{ title: 'Make a moment', animation: reducedMotion ? 'none' : 'fade_from_bottom' }} /><Stack.Screen name="feed-search" options={{ title: 'Find your spark' }} /><Stack.Screen name="moment/[id]" options={{ title: 'A shared moment' }} /><Stack.Screen name="notifications" options={{ title: 'Your activity' }} /><Stack.Screen name="verification" options={{ title: 'Creator verification' }} /><Stack.Screen name="flair" options={{ title: 'Flair studio' }} /><Stack.Screen name="packs" options={{ title: 'Flair packs' }} /><Stack.Screen name="sound/[id]" options={{ title: 'Sound' }} /><Stack.Screen name="tag/[tag]" options={{ title: 'Hashtag' }} /><Stack.Screen name="members" options={{ title: 'Members' }} /><Stack.Screen name="referrals" options={{ title: 'Invite friends' }} /><Stack.Screen name="collections" options={{ title: 'Favourites' }} /><Stack.Screen name="stickers" options={{ title: 'Stickers' }} /><Stack.Screen name="earnings" options={{ title: 'Earnings' }} /><Stack.Screen name="insights" options={{ title: 'Insights' }} /><Stack.Screen name="reading-lists" options={{ title: 'Reading lists' }} /><Stack.Screen name="reading-list/[id]" options={{ title: 'Reading list' }} /><Stack.Screen name="help" options={{ title: 'Help' }} /><Stack.Screen name="pack-create" options={{ title: 'Make a pack' }} /><Stack.Screen name="my-stickers" options={{ title: 'My stickers' }} /><Stack.Screen name="video-editor" options={{ title: 'Video editor', animation: reducedMotion ? 'none' : 'fade_from_bottom' }} /></Stack><Onboarding /></>;
}
export default function RootLayout() {
  const c = useColors();

  const [loaded, error] = useFonts({ Syne_500Medium, Syne_700Bold, NotoSans_400Regular, NotoSans_600SemiBold });
  return <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}><ExperienceProvider><StatusBar style="light" />{!loaded && !error ? <Busy /> : !firebaseReady ? <Notice title="Your next world is almost here." detail="IleOtaku’s native app is being prepared. Please check back soon." /> : <SessionProvider><ThemeProvider><SocialProvider><SoundsProvider><PushProvider><CallingProvider><ReadingReminder /><Navigation /></CallingProvider></PushProvider></SoundsProvider></SocialProvider></ThemeProvider></SessionProvider>}</ExperienceProvider></GestureHandlerRootView>;
}

export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  const c = useColors();

  return <View style={{ flex: 1, backgroundColor: c.bg }}><Notice title="Let’s try that again." detail="This screen couldn’t load. Your account and library are safe." action="Reload screen" onAction={() => { void retry(); }} /></View>;
}

