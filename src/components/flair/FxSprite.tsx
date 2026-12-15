import { memo, useId } from 'react';
import Svg, { ClipPath, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { fxColor, fxSpriteFor, type FxGradient, type FxSpriteDef } from '@/shared/fxArt';

/**
 * One piece of Ileotaku's own effect art (src/shared/fxArt.ts, the same drawings the website uses):
 * a crown, coin, spark, ember, petal, bolt, drum, dragon... `token` may also be an emoji saved by
 * an older record; it is drawn as the sprite that replaced it, never as the emoji.
 */
export const FxSprite = memo(function FxSprite({ token, sprite, size = 20, accent = '#d4a843', second, opacity }: {
  token?: string | null;
  sprite?: FxSpriteDef;
  size?: number;
  accent?: string;
  second?: string;
  opacity?: number;
}) {
  const uid = useId().replace(/[^A-Za-z0-9]/g, '');
  const def = sprite ?? fxSpriteFor(token);
  const b = second ?? accent;
  const ref = (paint: string | undefined) => {
    if (!paint) return undefined;
    const m = /^url\(#(.+)\)$/.exec(paint);
    return m ? `url(#${uid}${m[1]})` : fxColor(paint, accent, b);
  };
  return <Svg width={size} height={size} viewBox="0 0 100 100" opacity={opacity} pointerEvents="none" style={{ overflow: 'visible' }}>
    {(def.gradients?.length || def.clips?.length) ? <Defs>
      {def.gradients?.map((g) => <Gradient key={g.id} g={g} id={`${uid}${g.id}`} a={accent} b={b} />)}
      {def.clips?.map((c) => <ClipPath key={c.id} id={`${uid}${c.id}`}><Path d={c.d} /></ClipPath>)}
    </Defs> : null}
    {def.layers.map((l, i) => <Path key={i} d={l.d} fill={ref(l.fill) ?? 'none'} stroke={ref(l.stroke)} strokeWidth={l.width}
      strokeLinecap="round" strokeLinejoin="round" opacity={l.opacity} clipPath={l.clip ? `url(#${uid}${l.clip})` : undefined} />)}
  </Svg>;
});

function Gradient({ g, id, a, b }: { g: FxGradient; id: string; a: string; b: string }) {
  const stops = g.stops.map((s, i) => <Stop key={i} offset={s.at} stopColor={fxColor(s.color, a, b)} stopOpacity={s.opacity ?? 1} />);
  return g.kind === 'linear'
    ? <LinearGradient id={id} x1={g.x1 ?? 0} y1={g.y1 ?? 0} x2={g.x2 ?? 1} y2={g.y2 ?? 1}>{stops}</LinearGradient>
    : <RadialGradient id={id} cx={g.cx ?? 0.5} cy={g.cy ?? 0.5} r={g.r ?? 0.5} fx={g.fx ?? g.cx ?? 0.5} fy={g.fy ?? g.cy ?? 0.5}>{stops}</RadialGradient>;
}
