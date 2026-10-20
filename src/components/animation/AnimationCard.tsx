import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { safeMediaUrl } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import type { AnimationSeries, AnimationStatus } from '@/shared/animationTypes';
import { MotionPressable } from '../Motion';
import { type } from '../ui';

export function AnimationStatusPill({ status }: { status: AnimationStatus }) {
  const c = useColors();

  const color =
    status === 'approved'
      ? c.green
      : status === 'pending'
        ? c.goldLight
        : c.danger;
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        borderRadius: 9,
        paddingHorizontal: 9,
        paddingVertical: 5,
        backgroundColor: color + '16',
      }}
    >
      <Text
        style={{
          color,
          fontFamily: f.semibold,
          fontSize: 10,
          letterSpacing: 0.8,
        }}
      >
        {status === 'pending' ? 'IN REVIEW' : status.toUpperCase()}
      </Text>
    </View>
  );
}
export function AnimationCard({
  series,
  width,
}: {
  series: AnimationSeries;
  width: number;
}) {
  const c = useColors();

  const poster = safeMediaUrl(series.posterUrl);
  return (
    <MotionPressable
      accessibilityLabel={`Watch ${series.title} by ${series.creatorName}`}
      onPress={() =>
        router.push({ pathname: '/animation/[id]', params: { id: series.id } })
      }
      style={{ width, gap: 9 }}
    >
      <View
        style={{
          aspectRatio: 0.73,
          borderRadius: 23,
          overflow: 'hidden',
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.border,
        }}
      >
        {poster ? (
          <Image
            source={poster}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            recyclingKey={series.id}
          />
        ) : (
          <LinearGradient
            colors={['#4c3326', '#21182e', '#15110e']}
            style={[
              StyleSheet.absoluteFill,
              { alignItems: 'center', justifyContent: 'center' },
            ]}
          >
            <View
              style={{
                width: width * 0.8,
                height: width * 0.8,
                borderWidth: 1,
                borderColor: c.gold + '30',
                borderRadius: width,
              }}
            />
            <Ionicons
              style={{ position: 'absolute' }}
              name="film-outline"
              size={48}
              color={c.gold + '80'}
            />
          </LinearGradient>
        )}
        <LinearGradient
          colors={['transparent', '#0c0a07e8']}
          style={[
            StyleSheet.absoluteFill,
            { justifyContent: 'flex-end', padding: 13 },
          ]}
        >
          <View
            style={{
              alignSelf: 'flex-start',
              padding: 10,
              borderRadius: 22,
              backgroundColor: '#f8e8b721',
              borderWidth: 1,
              borderColor: '#f8e8b755',
            }}
          >
            <Ionicons
              name={
                series.source === 'official_external' ? 'open-outline' : 'play'
              }
              color={c.goldLight}
              size={17}
            />
          </View>
        </LinearGradient>
        <View
          style={{
            position: 'absolute',
            top: 11,
            left: 10,
            backgroundColor: '#0c0a07c9',
            borderRadius: 7,
            padding: 6,
          }}
        >
          <Text
            style={{
              fontFamily: f.semibold,
              fontSize: 8,
              letterSpacing: 1,
              color: c.goldLight,
            }}
          >
            {series.source === 'official_external'
              ? 'OFFICIAL STREAM'
              : series.source === 'creator'
                ? 'ORIGINAL'
                : 'OPEN ANIMATION'}
          </Text>
        </View>
      </View>
      <Text
        style={{ fontFamily: f.title, fontSize: 15, color: c.text }}
        numberOfLines={2}
      >
        {series.title}
      </Text>
      <Text style={type.small} numberOfLines={1}>
        {series.creatorName}
      </Text>
    </MotionPressable>
  );
}
