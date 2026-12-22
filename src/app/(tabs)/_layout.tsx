import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { useExperience } from '@/providers/Experience';
export default function TabsLayout() {
  const { reducedMotion } = useExperience();
  return <Tabs backBehavior="history" tabBar={props => <TabBar {...props} />} screenOptions={{ animation: reducedMotion ? 'none' : 'fade', headerShown: false }}>
    <Tabs.Screen name="index" options={{ title: 'Home' }} />
    <Tabs.Screen name="feed" options={{ title: 'Watch' }} />
    <Tabs.Screen name="animations" options={{ title: 'Anime' }} />
    <Tabs.Screen name="library" options={{ title: 'Library' }} />
    <Tabs.Screen name="profile" options={{ title: 'You' }} />
  </Tabs>;
}

