import { ReaderPreferenceSync } from '@/providers/ReaderPreferences';
import { DownloadsProvider } from '@/providers/Downloads';
import { OutboxProvider } from '@/providers/Outbox';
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
import { LaunchScreen } from '@/components/LaunchScreen';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useState } from 'react';

void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 0, fade: false });

function Navigation() {
  const c = useColors();

  const { profile } = useSession();
  const { reducedMotion } = useExperience();
  if (profile?.isBanned) return <Notice title="Account unavailable" detail="Contact IleOtaku support to appeal this account restriction." action="Sign out" onAction={() => { void signOut(firebase().auth); }} />;
  return <><Stack screenOptions={{ animation: reducedMotion ? 'none' : 'slide_from_right', header: () => <BackAffordance />, contentStyle: { backgroundColor: c.bg }, headerShadowVisible: false, animationDuration: 260 }}><Stack.Screen name="(tabs)" options={{ headerShown: false }} /><Stack.Screen name="auth" options={{ title: '', presentation: 'modal' }} /><Stack.Screen name="work/[id]" options={{ title: 'Discover' }} /><Stack.Screen name="read/[workId]/[chapterId]" options={{ title: 'Reading' }} /><Stack.Screen name="settings" options={{ title: 'Make yourself at home' }} /><Stack.Screen name="creator/[uid]" options={{ title: 'Creator' }} /><Stack.Screen name="saved" options={{ title: 'Saved moments' }} /><Stack.Screen name="studio" options={{ title: 'Clip Studio' }} /><Stack.Screen name="invite/[code]" options={{ title: 'Join a circle' }} /><Stack.Screen name="calls" options={{ title: "Your calls" }} /><Stack.Screen name="chat-media/[id]" options={{ title: "Shared moments" }} /><Stack.Screen name="story-create" options={{ title: "Your story" }} /><Stack.Screen name="stories/[uid]" options={{ headerShown: false }} /><Stack.Screen name="messages" options={{ headerShown: false }} /><Stack.Screen name="chat/[id]" options={{ headerShown: false }} /><Stack.Screen name="admin" options={{ headerShown: false }} /><Stack.Screen name="creator-studio" options={{ title: 'Your writing room' }} /><Stack.Screen name="animations" options={{ title: 'The screening room' }} /><Stack.Screen name="animation/[id]" options={{ title: 'Now showing' }} /><Stack.Screen name="animation-studio" options={{ title: 'Animation Studio', animation: reducedMotion ? 'none' : 'fade_from_bottom' }} /><Stack.Screen name="animation-edit/[id]" options={{ title: 'Your animation' }} /><Stack.Screen name="creator-new" options={{ title: 'New work' }} /><Stack.Screen name="chapter-edit/[workId]/[draftId]" options={{ title: 'Chapter studio' }} /><Stack.Screen name="writing/[id]" options={{ title: 'Your work' }} /><Stack.Screen name="compose" options={{ title: 'Make a moment', animation: reducedMotion ? 'none' : 'fade_from_bottom' }} /><Stack.Screen name="feed-search" options={{ title: 'Find your spark' }} /><Stack.Screen name="moment/[id]" options={{ title: 'A shared moment' }} /><Stack.Screen name="notifications" options={{ title: 'Your activity' }} /><Stack.Screen name="fan-art/[id]" options={{ title: 'Fan art' }} /><Stack.Screen name="classics" options={{ title: 'The classics' }} /><Stack.Screen name="reading-circle" options={{ title: 'Reading circle' }} /><Stack.Screen name="people/[uid]" options={{ title: 'Your people' }} /><Stack.Screen name="collections" options={{ title: 'Your collections' }} /><Stack.Screen name="collection/[id]" options={{ title: 'A curated world' }} /><Stack.Screen name="work-community/[id]" options={{ title: 'Reader community' }} /><Stack.Screen name="stickers" options={{ title: 'Sticker packs' }} /><Stack.Screen name="referrals" options={{ title: 'Invite your people' }} /><Stack.Screen name="reading-goals" options={{ title: 'Goals & achievements' }} /><Stack.Screen name="profile-visitors" options={{ title: 'Profile visitors' }} /><Stack.Screen name="downloads" options={{ title: 'Your offline library' }} /><Stack.Screen name="reading-history" options={{ title: 'Your reading journey' }} /><Stack.Screen name="delete-account" options={{ title: 'Account deletion' }} /><Stack.Screen name="support" options={{ title: 'Help & feedback' }} /><Stack.Screen name="verification" options={{ title: 'Creator verification' }} /></Stack><Onboarding /></>;
}
function Boot() {
  const [loaded, error] = useFonts({ Syne_500Medium, Syne_700Bold, NotoSans_400Regular, NotoSans_600SemiBold });
  const [launch, setLaunch] = useState(true), [fontTimeout, setFontTimeout] = useState(false);
  const ready = loaded || !!error || fontTimeout;
  const finish = useCallback(() => setLaunch(false), []);
  useEffect(() => { if (loaded || error) return; const timer = setTimeout(() => setFontTimeout(true), 7500); return () => clearTimeout(timer); }, [loaded, error]);
  return <><StatusBar style="light" /><View style={{ flex: 1 }} accessibilityElementsHidden={launch} importantForAccessibility={launch ? 'no-hide-descendants' : 'auto'}>{!ready ? <Busy /> : !firebaseReady ? <Notice title="Your next world is almost here." detail="IleOtaku’s native app is being prepared. Please check back soon." /> : <SessionProvider><OutboxProvider><DownloadsProvider><ThemeProvider><SocialProvider><SoundsProvider><PushProvider><CallingProvider><ReadingReminder /><ReaderPreferenceSync /><Navigation /></CallingProvider></PushProvider></SoundsProvider></SocialProvider></ThemeProvider></DownloadsProvider></OutboxProvider></SessionProvider>}</View>{launch && <LaunchScreen ready={ready} onFinish={finish} />}</>;
}
export default function RootLayout() {
  return <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#0c0a07' }}><ExperienceProvider><Boot /></ExperienceProvider></GestureHandlerRootView>;
}

export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  const c = useColors();
  useEffect(() => { void SplashScreen.hideAsync().catch(() => {}); }, []);

  return <View style={{ flex: 1, backgroundColor: c.bg }}><Notice title="Let’s try that again." detail="This screen couldn’t load. Your account and library are safe." action="Reload screen" onAction={() => { void retry(); }} /></View>;
}

