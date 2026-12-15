import { useCallback } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import {
  creatorCanPublish,
  creatorWorks,
} from '@/lib/creatorStudio';
import { useColors } from '@/lib/theme';
import { BrandMark } from '@/components/BrandMark';
import { Reveal } from '@/components/Motion';
import { Busy, Button, Label, Notice, type } from '@/components/ui';
export default function CreatorStudio() {
  const c = useColors();

  const { user, profile } = useSession(),
    load = useLoad(
      () =>
        user && creatorCanPublish(profile)
          ? creatorWorks(user.uid)
          : Promise.resolve([]),
      `${user?.uid}:${profile?.creatorAccessRevoked}:${profile?.isCreator}`,
    );
  const { reload } = load;
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  if (!user || !creatorCanPublish(profile))
    return (
      <Notice
        title="Your worlds start with you."
        detail="Activate a creator account from your profile to open your native writing studio."
        action="Your profile"
        onAction={() => router.push('/(tabs)/profile')}
      />
    );
  return (
    <ScrollView
      contentContainerStyle={{ padding: 24, paddingBottom: 60, gap: 23 }}
    >
      <Reveal><View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <BrandMark size={46} />
        <View>
          <Label>YOUR IMAGINATION, MADE REAL</Label>
          <Text style={type.title}>The writing room.</Text>
        </View>
      </View></Reveal>
      <Text style={type.body}>
        Start a world. Save a chapter. Share it when it’s ready. Your work and
        drafts stay connected across mobile and web.
      </Text>
      <Button title="Start a new work" onPress={() => router.push('/creator-new')} />
      <Button secondary title="Create films & series · Animation Studio" onPress={() => router.push('/animation-studio')} />
      <Button secondary title="Earnings & payouts" onPress={() => router.push('/earnings')} />
      <Button secondary title="Insights" onPress={() => router.push('/insights')} />
      <Button secondary title="Make a flair pack" onPress={() => router.push('/pack-create')} />
      {load.loading ? (
        <Busy />
      ) : load.error ? (
        <Notice
          title="Your works couldn’t load."
          detail={load.error}
          action="Try again"
          onAction={() => {
            void load.reload();
          }}
        />
      ) : (
        load.data?.map((work) => (
          <View
            key={work.id}
            style={{
              borderRadius: 22,
              backgroundColor: c.surface,
              padding: 20,
              borderWidth: 1,
              borderColor: c.border,
              gap: 14,
            }}
          >
            <View style={{ flexDirection: 'row', gap: 15 }}>
              <Image
                source={work.coverURL}
                style={{ width: 68, height: 95, borderRadius: 14 }}
              />
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={type.heading}>{work.title}</Text>
                <Text
                  style={[
                    { ...type.label, color: c.gold },
                    { color: work.status === 'published' ? c.green : c.gold },
                  ]}
                >
                  {work.status.toUpperCase()}
                </Text>
                <Text style={type.small}>
                  {work.chapterCount ?? 0} chapters · {work.views ?? 0} reads
                </Text>
              </View>
            </View>
            {work.rejectionReason && (
              <Text style={[type.small, { color: c.danger }]}>
                {work.rejectionReason}
              </Text>
            )}
            <Button
              secondary
              title="Enter writing room"
              onPress={() =>
                router.push({
                  pathname: '/writing/[id]',
                  params: { id: work.id },
                })
              }
            />
            {work.status === 'published' && work.certId && (
              <Button
                secondary
                title="Copyright certificate"
                onPress={() =>
                  router.push({
                    pathname: '/certificate/[workId]',
                    params: { workId: work.id },
                  })
                }
              />
            )}
            {work.status === 'published' && (
              <Button
                secondary
                title="View public work"
                onPress={() =>
                  router.push({
                    pathname: '/work/[id]',
                    params: { id: work.id },
                  })
                }
              />
            )}
          </View>
        ))
      )}
      {!load.loading && !load.data?.length && (
        <Text style={[type.body, { textAlign: 'center', padding: 25 }]}>
          Your first world is waiting to be written.
        </Text>
      )}
    </ScrollView>
  );
}
