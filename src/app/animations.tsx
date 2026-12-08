import { useMemo, useState } from 'react';
import {
  FlatList,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';
import { animationCatalog } from '@/lib/animation';
import { creatorCanPublish } from '@/lib/creatorStudio';
import { useColors } from '@/lib/theme';
import { useLoad } from '@/hooks/useLoad';
import { useSession } from '@/providers/Session';
import { AnimationCard } from '@/components/animation/AnimationCard';
import { ScreeningHero } from '@/components/animation/ScreeningHero';
import { MotionPressable, Reveal } from '@/components/Motion';
import { Busy, Button, Field, Label, Notice, type } from '@/components/ui';

const filters = [
  'All',
  'Originals',
  'Open animation',
  'Official streams',
] as const;
export default function Animations() {
  const c = useColors();

  const { user, profile } = useSession(),
    { width } = useWindowDimensions();
  const [search, setSearch] = useState(''),
    [filter, setFilter] = useState<(typeof filters)[number]>('All');
  const load = useLoad(animationCatalog, `${user?.uid ?? 'guest'}:animations`);
  const series = useMemo(
    () =>
      (load.data ?? []).filter((item) => {
        const source =
          filter === 'Originals'
            ? 'creator'
            : filter === 'Open animation'
              ? 'open_license'
              : filter === 'Official streams'
                ? 'official_external'
                : null;
        return (
          (!source || item.source === source) &&
          `${item.title} ${item.synopsis} ${item.creatorName}`
            .toLocaleLowerCase()
            .includes(search.trim().toLocaleLowerCase())
        );
      }),
    [load.data, search, filter],
  );
  const columns = width >= 700 ? 4 : 2,
    cardWidth = (width - 48 - 16 * (columns - 1)) / columns;
  return (
    <FlatList
      key={columns}
      data={series}
      numColumns={columns}
      keyExtractor={(item) => item.id}
      columnWrapperStyle={{ gap: 16 }}
      contentContainerStyle={{ padding: 24, paddingBottom: 60, gap: 24 }}
      refreshing={load.loading && !!load.data}
      onRefresh={() => {
        void load.reload();
      }}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={{ gap: 23 }}>
          {!search && filter === 'All' && series.length > 0 && <ScreeningHero series={series} width={width} />}
          <Reveal>
            <Label>STORIES THAT MOVE YOU</Label>
            <Text style={[type.title, { marginTop: 10 }]}>
              The screening room<Text style={{ color: c.gold }}>.</Text>
            </Text>
            <Text style={[type.body, { marginTop: 9 }]}>
              Independent worlds. Original voices. Something worth pressing play
              for.
            </Text>
          </Reveal>
          {creatorCanPublish(profile) && (
            <Button
              secondary
              title="Open Animation Studio"
              onPress={() => router.push('/animation-studio')}
            />
          )}
          <Field
            label="Find an animation"
            value={search}
            onChangeText={setSearch}
            placeholder="Title, creator or story…"
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {filters.map((value) => (
              <MotionPressable
                key={value}
                accessibilityState={{ selected: filter === value }}
                onPress={() => setFilter(value)}
                style={{
                  paddingVertical: 12,
                  paddingHorizontal: 16,
                  borderRadius: 20,
                  backgroundColor: value === filter ? c.gold : c.surface,
                  borderWidth: 1,
                  borderColor: c.border,
                }}
              >
                <Text
                  style={[
                    type.small,
                    { color: value === filter ? c.bg : c.muted },
                  ]}
                >
                  {value}
                </Text>
              </MotionPressable>
            ))}
          </ScrollView>
        </View>
      }
      renderItem={({ item, index }) => (
        <Reveal delay={(index % 8) * 40}>
          <AnimationCard series={item} width={cardWidth} />
        </Reveal>
      )}
      ListEmptyComponent={
        load.loading ? (
          <Busy />
        ) : load.error ? (
          <Notice
            title="The screening room couldn’t load."
            detail={load.error}
            action="Try again"
            onAction={() => {
              void load.reload();
            }}
          />
        ) : (
          <Notice
            title={
              search || filter !== 'All'
                ? 'No matching animations yet.'
                : 'The screen is yours.'
            }
            detail="Explore another title or return as more animations arrive."
          />
        )
      }
      ListFooterComponent={
        load.error && !!series.length ? (
          <Text
            accessibilityRole="alert"
            style={[type.small, { color: c.danger }]}
          >
            {load.error}
          </Text>
        ) : undefined
      }
    />
  );
}
