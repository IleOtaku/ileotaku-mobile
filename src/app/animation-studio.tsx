import { useCallback, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { creatorCanPublish } from '@/lib/creatorStudio';
import { myAnimations } from '@/lib/animation';
import { useColors } from '@/lib/theme';
import { safeMediaUrl } from '@/lib/policy';
import { Image } from 'expo-image';
import { NewAnimation } from '@/components/animation/AnimationForms';
import { AnimationStatusPill } from '@/components/animation/AnimationCard';
import { MotionPressable, Reveal } from '@/components/Motion';
import { Busy, Button, Label, Notice, type } from '@/components/ui';

export default function AnimationStudio() {
  const c = useColors();

  const { user, profile } = useSession(),
    allowed = creatorCanPublish(profile);
  const load = useLoad(
    (signal) =>
      user && allowed ? myAnimations(user.uid, signal) : Promise.resolve([]),
    `${user?.uid}:${allowed}`,
  );
  const [creating, setCreating] = useState(false),
    reload = load.reload,
    initialFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (initialFocus.current) initialFocus.current = false;
      else void reload();
    }, [reload]),
  );
  if (!user || !allowed)
    return (
      <Notice
        title="Your worlds start with you."
        detail="Activate your creator account to open Animation Studio."
        action="Your profile"
        onAction={() => router.push('/(tabs)/profile')}
      />
    );
  return (
    <ScrollView
      contentContainerStyle={{ padding: 24, paddingBottom: 60, gap: 23 }}
    >
      <Reveal>
        <Label>FRAME BY FRAME, YOUR WORLD</Label>
        <Text style={[type.title, { marginTop: 9 }]}>
          Animation Studio<Text style={{ color: c.gold }}>.</Text>
        </Text>
        <Text style={[type.body, { marginTop: 10 }]}>
          Your films and series, from the first upload to the first audience.
          Everything stays connected with the website.
        </Text>
      </Reveal>
      {load.data?.length ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[
            ['Projects', load.data.length],
            ['Live', load.data.filter((s) => s.status === 'approved').length],
            ['In review', load.data.filter((s) => s.status === 'pending').length],
          ].map(([label, value]) => (
            <View key={label} style={{ flex: 1, padding: 12, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
              <Text style={type.small}>{label}</Text>
              <Text style={[type.heading, { marginTop: 2 }]}>{value}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <Button
        title="Start an animation series"
        onPress={() => setCreating(true)}
      />
      {load.loading && !load.data ? (
        <Busy />
      ) : load.error ? (
        <Notice
          title="Your animations couldn’t load."
          detail={load.error}
          action="Try again"
          onAction={() => {
            void load.reload();
          }}
        />
      ) : load.data?.length ? (
        load.data.map((series, index) => (
          <Reveal key={series.id} delay={index * 40}>
            <MotionPressable
              accessibilityLabel={`Manage ${series.title}`}
              onPress={() =>
                router.push({
                  pathname: '/animation-edit/[id]',
                  params: { id: series.id },
                })
              }
              style={{
                backgroundColor: c.surface,
                padding: 22,
                gap: 13,
                borderRadius: 24,
                borderWidth: 1,
                borderColor: c.border,
              }}
            >
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
              >
                {safeMediaUrl(series.posterUrl) ? (
                  <Image source={safeMediaUrl(series.posterUrl)} contentFit="cover" style={{ width: 54, height: 76, borderRadius: 8, transform: [{ perspective: 600 }, { rotateY: '-14deg' }], shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 6 }} />
                ) : (
                  <Ionicons name="film-outline" size={31} color={c.gold} />
                )}
                <Text style={[type.heading, { flex: 1 }]}>{series.title}</Text>
                <Ionicons name="arrow-forward" color={c.gold} size={19} />
              </View>
              <AnimationStatusPill status={series.status} />
              <Text style={type.small} numberOfLines={2}>
                {series.synopsis}
              </Text>
              {series.reviewNote && (
                <Text style={[type.small, { color: c.goldLight }]}>
                  Team note: {series.reviewNote}
                </Text>
              )}
            </MotionPressable>
          </Reveal>
        ))
      ) : (
        <Notice
          title="Every frame begins with an idea."
          detail="Start your first animation series, then add episodes for review."
        />
      )}
      <Button
        secondary
        title="Explore the screening room"
        onPress={() => router.push('/animations')}
      />
      {creating && (
        <NewAnimation
          key={user.uid}
          uid={user.uid}
          close={() => {
            setCreating(false);
            void load.reload();
          }}
        />
      )}
    </ScrollView>
  );
}
