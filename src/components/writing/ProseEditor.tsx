import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeOut, ReduceMotion, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import { File } from 'expo-file-system';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { readerPalettes } from '@/lib/experience';
import { applyFormat, changeSize, countWords, creditWords, dayKey, findAll, mentioned, outline, readBible, readGoals, readHistory, replaceAll, saveBible, saveGoals, streak, textStats, tidy, type BibleEntry, type BibleKind, type Format, type Selection, type Snapshot, type WritingGoals } from '@/lib/writingTools';
import { readableError } from '@/lib/policy';
import { fonts as f } from '@/lib/theme';
import { NativeSheet } from '@/components/NativeSheet';
import { Button } from '@/components/ui';
import type { ChapterState } from '@/hooks/useChapterDraft';

type Theme = 'night' | 'sepia' | 'paper';
type Sheet = null | 'stats' | 'history' | 'find' | 'bible' | 'goal' | 'preview' | 'outline';
const PREFS = 'ileotaku:writer-prefs:v1';
const clockNow = () => Date.now();

const ACTIONS: { kind: Format; label: string; icon?: React.ComponentProps<typeof Ionicons>['name']; text?: string }[] = [
  { kind: 'bold', label: 'Bold', text: 'B' }, { kind: 'italic', label: 'Italic', text: 'I' }, { kind: 'heading', label: 'Heading', text: 'H' },
  { kind: 'dialogue', label: 'Dialogue quotes', text: '“ ”' }, { kind: 'dash', label: 'Em dash', text: '—' }, { kind: 'ellipsis', label: 'Ellipsis', text: '…' },
  { kind: 'break', label: 'Scene break', icon: 'remove-outline' },
];

/** Reader-accurate rendering: the same rules the app's reader uses. */
function Rendered({ text, palette, size }: { text: string; palette: (typeof readerPalettes)[Theme]; size: number }) {
  const rows = text.split(/\n\s*\n/).map(t => t.trim()).filter(Boolean);
  return <View>{rows.map((row, i) => {
    if (row === '---') return <Text key={i} style={{ textAlign: 'center', color: palette.accent, marginVertical: 26 }}>✦  ✦  ✦</Text>;
    const heading = row.startsWith('## ');
    return <Text key={i} style={{ color: palette.text, fontFamily: heading ? f.title : f.body, fontSize: heading ? size + 4 : size, lineHeight: size * 1.85, marginBottom: 22 }}>
      {(heading ? row.slice(3) : row).split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, j) => part.startsWith('**') && part.endsWith('**') ? <Text key={j} style={{ fontFamily: f.semibold }}>{part.slice(2, -2)}</Text> : part.startsWith('*') && part.endsWith('*') && part.length > 2 ? <Text key={j} style={{ fontStyle: 'italic' }}>{part.slice(1, -1)}</Text> : part)}
    </Text>;
  })}</View>;
}

export function ProseEditor({ uid, workId, chapterId, workTitle, state, update, readOnly, statusLine, busy, onSave, onPublish, onSettings, onClose }: {
  uid: string; workId: string; chapterId: string; workTitle: string; state: ChapterState; update: (p: Partial<ChapterState>) => void; readOnly: boolean;
  statusLine: string; busy: boolean; onSave: () => void; onPublish: () => void; onSettings: () => void; onClose: () => void;
}) {
  const [theme, setTheme] = useState<Theme>('night'), [size, setSize] = useState(18), [focus, setFocus] = useState(false), [sheet, setSheet] = useState<Sheet>(null);
  const [forced, setForced] = useState<Selection | undefined>(undefined), selection = useRef<Selection>({ start: state.body.length, end: state.body.length });
  const [goals, setGoals] = useState<WritingGoals | null>(null), [sprint, setSprint] = useState<{ ends: number; startWords: number; minutes: number } | null>(null), [now, setNow] = useState(() => Date.now());
  const [stacks, setStacks] = useState<{ undo: string[]; redo: string[] }>({ undo: [], redo: [] }), lastPush = useRef(0);
  const p = readerPalettes[theme], body = state.body;
  const words = useMemo(() => countWords(body), [body]);
  const [credited, setCredited] = useState(words), input = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    void AsyncStorage.getItem(PREFS).then(raw => { try { const v = raw ? JSON.parse(raw) : null; if (v?.theme && v.theme in readerPalettes) setTheme(v.theme); if (typeof v?.size === 'number') setSize(Math.min(26, Math.max(14, v.size))); } catch { /* defaults */ } });
    void readGoals(uid).then(setGoals);
  }, [uid]);
  useEffect(() => { void AsyncStorage.setItem(PREFS, JSON.stringify({ theme, size })).catch(() => {}); }, [theme, size]);
  // Credit new words to today's goal every so often and when leaving; deletions never count against you.
  const credit = useEffectEvent(() => {
    const gained = words - credited;
    setCredited(words);
    if (gained > 0 && goals) { const next = creditWords(goals, gained); setGoals(next); void saveGoals(uid, next).catch(() => {}); }
  });
  useEffect(() => { const t = setInterval(() => credit(), 20000); return () => { clearInterval(t); credit(); }; }, []);
  const finishSprint = useEffectEvent(() => {
    if (!sprint) return;
    const written = Math.max(0, words - sprint.startWords);
    setSprint(null);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    Alert.alert('Sprint finished', `${written.toLocaleString()} words in ${sprint.minutes} minutes. ${written >= sprint.minutes * 20 ? 'Strong pace.' : 'Every word counts.'}`);
  });
  useEffect(() => {
    if (!sprint) return;
    const ends = sprint.ends;
    const t = setInterval(() => { const at = clockNow(); setNow(at); if (at >= ends) finishSprint(); }, 1000);
    return () => clearInterval(t);
  }, [sprint]);

  const remember = (prev: string) => setStacks(st => ({ undo: [...st.undo.slice(-80), prev], redo: [] }));
  const setBody = (next: string) => { remember(body); lastPush.current = clockNow(); update({ body: next }); };
  const onType = (next: string) => {
    // Typing groups into undo steps at pauses of over a second.
    const at = clockNow();
    if (at - lastPush.current > 1200) remember(body);
    lastPush.current = at;
    update({ body: next });
  };
  const undo = () => { const prev = stacks.undo.at(-1); if (prev === undefined) return; setStacks(st => ({ undo: st.undo.slice(0, -1), redo: [...st.redo, body] })); update({ body: prev }); };
  const redo = () => { const next = stacks.redo.at(-1); if (next === undefined) return; setStacks(st => ({ undo: [...st.undo, body], redo: st.redo.slice(0, -1) })); update({ body: next }); };
  const format = (kind: Format) => {
    const out = applyFormat(body, selection.current, kind);
    setBody(out.text);
    selection.current = out.selection; setForced(out.selection);
    void Haptics.selectionAsync().catch(() => {});
    input.current?.focus();
  };
  const tidyUp = () => { const t = tidy(body); if (t !== body) { setBody(t); void Haptics.selectionAsync().catch(() => {}); } };
  const importText = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['text/plain', 'text/markdown'], copyToCacheDirectory: true });
      const asset = r.canceled ? null : r.assets[0];
      if (!asset) return;
      const file = new File(asset.uri);
      if (file.size > 800000) throw Error('Import a text file under 800 KB.');
      const text = await file.text();
      if (text.length > 200000) throw Error('A chapter can contain up to 200,000 characters.');
      Alert.alert('Import this file?', body.trim() ? 'Replace the chapter, or add the file at the end.' : undefined, [
        { text: 'Cancel', style: 'cancel' },
        ...(body.trim() ? [{ text: 'Add at end', onPress: () => setBody(`${body.trimEnd()}\n\n${text.trim()}`) }] : []),
        { text: body.trim() ? 'Replace' : 'Import', style: body.trim() ? 'destructive' as const : 'default' as const, onPress: () => setBody(text) },
      ]);
    } catch (e) { Alert.alert('Couldn’t import that', readableError(e)); }
  };

  const today = goals ? goals.days[dayKey()] ?? 0 : 0, goal = goals?.daily ?? 500, todayLive = today + Math.max(0, words - credited);
  const progress = Math.min(1, todayLive / goal), left = sprint ? Math.max(0, Math.ceil((sprint.ends - now) / 1000)) : 0;
  const bar = useAnimatedStyle(() => ({ width: withTiming(`${Math.round(progress * 100)}%`, { duration: 400, reduceMotion: ReduceMotion.System }) }));
  const tool = (icon: React.ComponentProps<typeof Ionicons>['name'], label: string, run: () => void, disabled = false) => <ToolButton key={label} icon={icon} label={label} onPress={run} disabled={disabled} color={p.text} />;

  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: p.background }}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      {!focus ? <Animated.View entering={FadeIn} exiting={FadeOut} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, gap: 2 }}>
        {tool('chevron-back', 'Close', onClose)}
        <View style={{ flex: 1, paddingHorizontal: 4 }}>
          <Text numberOfLines={1} style={{ color: p.muted, fontFamily: f.body, fontSize: 10, letterSpacing: 1 }}>{workTitle.toUpperCase()} · CH. {state.number}</Text>
          <Text numberOfLines={1} style={{ color: p.muted, fontFamily: f.body, fontSize: 10 }}>{statusLine}</Text>
        </View>
        {!readOnly ? <>{tool('arrow-undo', 'Undo', undo, !stacks.undo.length)}{tool('arrow-redo', 'Redo', redo, !stacks.redo.length)}</> : null}
        {tool('eye-outline', 'Preview as a reader', () => setSheet('preview'))}
        {!readOnly ? tool('settings-outline', 'Chapter settings', onSettings) : null}
        {!readOnly ? <Pressable accessibilityRole="button" accessibilityLabel="Save" disabled={busy} onPress={onSave} style={{ marginLeft: 4, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, backgroundColor: p.accent, opacity: busy ? 0.6 : 1 }}><Text style={{ color: p.background, fontFamily: f.semibold, fontSize: 13 }}>{busy ? 'Saving…' : 'Save'}</Text></Pressable> : null}
      </Animated.View> : null}

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 24, paddingTop: focus ? 40 : 12, paddingBottom: 120 }}>
        <TextInput value={state.title} onChangeText={title => update({ title })} editable={!readOnly} maxLength={150} placeholder="Chapter title" placeholderTextColor={p.muted} accessibilityLabel="Chapter title"
          style={{ color: p.text, fontFamily: f.title, fontSize: size + 10, lineHeight: (size + 10) * 1.25, paddingVertical: 6 }} multiline />
        <View style={{ width: 40, height: 2, backgroundColor: p.accent, marginVertical: 14 }} />
        <TextInput ref={input} value={body} onChangeText={onType} editable={!readOnly} multiline scrollEnabled={false} maxLength={200000}
          selection={forced} onSelectionChange={e => { selection.current = e.nativeEvent.selection; if (forced) setForced(undefined); }}
          placeholder="It began with…" placeholderTextColor={p.muted} accessibilityLabel="Chapter text" textAlignVertical="top" autoCorrect spellCheck autoCapitalize="sentences"
          style={{ color: p.text, fontFamily: f.body, fontSize: size, lineHeight: size * 1.75, minHeight: 400 }} />
      </ScrollView>

      {!readOnly && !focus ? <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, borderTopWidth: 1, borderColor: p.border, backgroundColor: p.surface }} contentContainerStyle={{ paddingHorizontal: 8, paddingVertical: 6, gap: 4, alignItems: 'center' }}>
        {ACTIONS.map(a => <Pressable key={a.kind} accessibilityRole="button" accessibilityLabel={a.label} onPress={() => format(a.kind)} style={{ minWidth: 40, height: 36, paddingHorizontal: 8, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: p.background }}>
          {a.icon ? <Ionicons name={a.icon} size={20} color={p.text} /> : <Text style={{ color: p.text, fontFamily: a.kind === 'bold' || a.kind === 'heading' ? f.title : f.body, fontStyle: a.kind === 'italic' ? 'italic' : 'normal', fontSize: 15 }}>{a.text}</Text>}
        </Pressable>)}
        <View style={{ width: 1, height: 24, backgroundColor: p.border, marginHorizontal: 4 }} />
        {tool('search', 'Find and replace', () => setSheet('find'))}
        {tool('list', 'Outline', () => setSheet('outline'))}
        {tool('people-outline', 'Story bible', () => setSheet('bible'))}
        {tool('time-outline', 'Version history', () => setSheet('history'))}
        {tool('stats-chart-outline', 'Chapter stats', () => setSheet('stats'))}
        <ToolButton icon="sparkles-outline" label="Tidy typography" disabled={false} color={p.text} onPress={tidyUp} />
        <ToolButton icon="document-text-outline" label="Import a text file" disabled={false} color={p.text} onPress={() => { void importText(); }} />
      </ScrollView> : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 7, backgroundColor: p.surface }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Today ${todayLive} of ${goal} words. Open goals and sprints`} onPress={() => setSheet('goal')} style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: p.text, fontFamily: f.semibold, fontSize: 11 }}>{words.toLocaleString()} words · {Math.max(1, Math.round(words / 220))} min</Text>
            <Text style={{ color: p.muted, fontFamily: f.body, fontSize: 11 }}>{sprint ? `Sprint ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} · +${Math.max(0, words - sprint.startWords)}` : `Today ${todayLive}/${goal}`}</Text>
          </View>
          <View style={{ height: 3, borderRadius: 2, backgroundColor: p.border, overflow: 'hidden' }}><Animated.View style={[{ height: 3, backgroundColor: progress >= 1 ? '#5fd38d' : p.accent }, bar]} /></View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={focus ? 'Leave focus mode' : 'Focus mode'} onPress={() => setFocus(!focus)} hitSlop={8}><Ionicons name={focus ? 'contract-outline' : 'expand-outline'} size={19} color={p.muted} /></Pressable>
      </View>
    </KeyboardAvoidingView>

    {sheet === 'preview' ? <NativeSheet title="As readers will see it" close={() => setSheet(null)}>
      <View style={{ backgroundColor: p.background, borderRadius: 18, padding: 18 }}>
        <Text style={{ color: p.accent, fontFamily: f.semibold, fontSize: 9, letterSpacing: 2 }}>CHAPTER {state.number}</Text>
        <Text style={{ color: p.text, fontFamily: f.title, fontSize: 26, lineHeight: 33, marginVertical: 10 }}>{state.title || 'Untitled chapter'}</Text>
        <Rendered text={body} palette={p} size={size} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>{(['night', 'sepia', 'paper'] as Theme[]).map(t => <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: theme === t }} onPress={() => setTheme(t)} style={{ flex: 1, padding: 12, borderRadius: 14, alignItems: 'center', backgroundColor: readerPalettes[t].background, borderWidth: 2, borderColor: theme === t ? p.accent : readerPalettes[t].border }}><Text style={{ color: readerPalettes[t].text, fontFamily: f.semibold, textTransform: 'capitalize' }}>{t}</Text></Pressable>)}</View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center', justifyContent: 'center' }}>
        <Button secondary title="A−" onPress={() => setSize(s => Math.max(14, s - 1))} /><Text style={{ color: p.muted, fontFamily: f.body }}>Text {size}</Text><Button secondary title="A+" onPress={() => setSize(s => Math.min(26, s + 1))} />
      </View>
      {!readOnly ? <View style={{ marginTop: 14 }}><Button title="Publish this chapter" disabled={busy} onPress={() => { setSheet(null); onPublish(); }} /></View> : null}
    </NativeSheet> : null}
    {sheet === 'stats' ? <StatsSheet text={body} close={() => setSheet(null)} /> : null}
    {sheet === 'find' ? <FindSheet text={body} onReplace={t => setBody(t)} onJump={at => { const s = { start: at, end: at }; selection.current = s; setForced(s); setSheet(null); input.current?.focus(); }} close={() => setSheet(null)} /> : null}
    {sheet === 'outline' ? <NativeSheet title="Outline" close={() => setSheet(null)}>
      {outline(body).length ? outline(body).map((o, i) => <Pressable key={i} accessibilityRole="button" onPress={() => { const s = { start: o.at, end: o.at }; selection.current = s; setForced(s); setSheet(null); input.current?.focus(); }} style={{ paddingVertical: 12, borderBottomWidth: 1, borderColor: '#ffffff14' }}><Text style={{ color: '#f5ede0', fontFamily: f.semibold }}>{o.title}</Text></Pressable>)
        : <Text style={{ color: '#ab9981', fontFamily: f.body }}>Add “## ” headings (the H button) to break a long chapter into parts. They show here so you can jump between them.</Text>}
    </NativeSheet> : null}
    {sheet === 'history' ? <HistorySheet uid={uid} workId={workId} chapterId={chapterId} current={body} readOnly={readOnly} onRestore={s => { setBody(s.text); update({ title: s.title }); setSheet(null); }} close={() => setSheet(null)} /> : null}
    {sheet === 'bible' ? <BibleSheet uid={uid} workId={workId} text={body} readOnly={readOnly} close={() => setSheet(null)} /> : null}
    {sheet === 'goal' && goals ? <NativeSheet title="Goals & sprints" close={() => setSheet(null)}>
      <View style={{ gap: 14 }}>
        <Text style={{ color: '#f5ede0', fontFamily: f.title, fontSize: 22 }}>{todayLive.toLocaleString()} / {goal.toLocaleString()} today</Text>
        <Text style={{ color: '#ab9981', fontFamily: f.body }}>🔥 {streak(creditWords(goals, Math.max(0, words - credited)))}-day streak. Deleting never counts against you.</Text>
        <WeekBars goals={goals} extra={Math.max(0, words - credited)} />
        <Text style={{ color: '#f5ede0', fontFamily: f.semibold }}>Daily goal</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[250, 500, 1000, 1667, 2500].map(n => <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: goal === n }} onPress={() => { const next = { ...goals, daily: n }; setGoals(next); void saveGoals(uid, next); }} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 16, borderWidth: 1, borderColor: goal === n ? '#e4b957' : '#34291b', backgroundColor: goal === n ? '#e4b95722' : 'transparent' }}><Text style={{ color: goal === n ? '#e4b957' : '#ab9981', fontFamily: f.semibold, fontSize: 12 }}>{n === 1667 ? '1,667 (NaNo)' : n.toLocaleString()}</Text></Pressable>)}</View>
        <Text style={{ color: '#f5ede0', fontFamily: f.semibold }}>Word sprint</Text>
        {sprint ? <Button secondary title={`Stop sprint (${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left)`} onPress={() => setSprint(null)} />
          : <View style={{ flexDirection: 'row', gap: 8 }}>{[5, 10, 15, 25].map(m => <View key={m} style={{ flex: 1 }}><Button secondary title={`${m} min`} onPress={() => { const at = clockNow(); setSprint({ ends: at + m * 60000, startWords: words, minutes: m }); setNow(at); setFocus(true); setSheet(null); }} /></View>)}</View>}
        <Text style={{ color: '#ab9981', fontFamily: f.body, fontSize: 12 }}>Sprints switch on focus mode. The timer sits in the bottom bar.</Text>
      </View>
    </NativeSheet> : null}
  </SafeAreaView>;
}

function ToolButton({ icon, label, onPress, disabled, color }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; disabled: boolean; color: string }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} hitSlop={6} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 }}><Ionicons name={icon} size={20} color={color} /></Pressable>;
}

function WeekBars({ goals, extra }: { goals: WritingGoals; extra: number }) {
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); const k = dayKey(d); return { k, label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), n: (goals.days[k] ?? 0) + (i === 6 ? extra : 0) }; });
  const max = Math.max(goals.daily, ...days.map(d => d.n));
  return <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 90 }}>
    {days.map((d, i) => <View key={d.k} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
      <Animated.View entering={FadeIn.delay(i * 50)} style={{ width: '100%', height: Math.max(3, d.n / max * 70), borderRadius: 5, backgroundColor: d.n >= goals.daily ? '#5fd38d' : '#e4b95788' }} />
      <Text style={{ color: '#ab9981', fontSize: 10, fontFamily: f.body }}>{d.label}</Text>
    </View>)}
  </View>;
}

function StatsSheet({ text, close }: { text: string; close: () => void }) {
  const s = textStats(text);
  const rows: [string, string][] = [['Words', s.words.toLocaleString()], ['Characters', s.characters.toLocaleString()], ['Paragraphs', String(s.paragraphs)], ['Sentences', String(s.sentences)], ['Average sentence', `${s.averageSentence} words`], ['Dialogue', `${s.dialogue}%`], ['Reading time', `${s.readingMinutes} min`], ['Readability', `${s.readability} · ${s.readabilityLabel}`]];
  return <NativeSheet title="Chapter stats" close={close}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {rows.map(([k, v], i) => <Animated.View key={k} entering={FadeIn.delay(i * 40)} style={{ width: '47%', flexGrow: 1, padding: 14, borderRadius: 16, backgroundColor: '#211b13', borderWidth: 1, borderColor: '#34291b' }}>
        <Text style={{ color: '#ab9981', fontFamily: f.body, fontSize: 11 }}>{k}</Text><Text style={{ color: '#f5ede0', fontFamily: f.title, fontSize: 18, marginTop: 4 }}>{v}</Text>
      </Animated.View>)}
    </View>
    <Text style={{ color: '#ab9981', fontFamily: f.body, fontSize: 12, marginTop: 12 }}>Webnovel chapters usually land between 1,500 and 3,000 words. Short sentences and dialogue read faster on a phone.</Text>
  </NativeSheet>;
}

function FindSheet({ text, onReplace, onJump, close }: { text: string; onReplace: (t: string) => void; onJump: (at: number) => void; close: () => void }) {
  const [q, setQ] = useState(''), [r, setR] = useState(''), [matchCase, setMatchCase] = useState(false);
  const hits = findAll(text, q, matchCase);
  const field = { color: '#f5ede0', fontFamily: f.body, fontSize: 15, borderRadius: 14, borderWidth: 1, borderColor: '#34291b', padding: 12, backgroundColor: '#0c0a07' } as const;
  return <NativeSheet title="Find & replace" close={close}>
    <View style={{ gap: 10 }}>
      <TextInput value={q} onChangeText={setQ} autoFocus placeholder="Find" placeholderTextColor="#74634d" accessibilityLabel="Find" style={field} />
      <TextInput value={r} onChangeText={setR} placeholder="Replace with" placeholderTextColor="#74634d" accessibilityLabel="Replace with" style={field} />
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: matchCase }} onPress={() => setMatchCase(!matchCase)} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Ionicons name={matchCase ? 'checkbox' : 'square-outline'} size={18} color="#e4b957" /><Text style={{ color: '#f5ede0', fontFamily: f.body }}>Match case</Text></Pressable>
      <Text style={{ color: '#ab9981', fontFamily: f.body }}>{q ? `${hits.length} match${hits.length === 1 ? '' : 'es'}` : 'Type to search this chapter.'}</Text>
      {hits.slice(0, 30).map((at, i) => <Pressable key={at} accessibilityRole="button" onPress={() => onJump(at)} style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: '#ffffff10' }}>
        <Text numberOfLines={2} style={{ color: '#d8ccb8', fontFamily: f.body, fontSize: 13 }}><Text style={{ color: '#ab9981' }}>{i + 1}. </Text>…{text.slice(Math.max(0, at - 30), at)}<Text style={{ backgroundColor: '#e4b95755', color: '#fff' }}>{text.slice(at, at + q.length)}</Text>{text.slice(at + q.length, at + q.length + 40)}…</Text>
      </Pressable>)}
      <Button title={`Replace all${hits.length ? ` (${hits.length})` : ''}`} disabled={!q || !hits.length} onPress={() => { const out = replaceAll(text, q, r, matchCase); onReplace(out.text); Alert.alert('Replaced', `${out.count} change${out.count === 1 ? '' : 's'}. Undo brings them back.`); close(); }} />
    </View>
  </NativeSheet>;
}

function HistorySheet({ uid, workId, chapterId, current, readOnly, onRestore, close }: { uid: string; workId: string; chapterId: string; current: string; readOnly: boolean; onRestore: (s: Snapshot) => void; close: () => void }) {
  const [list, setList] = useState<Snapshot[] | null>(null), [open, setOpen] = useState<Snapshot | null>(null);
  useEffect(() => { void readHistory(uid, workId, chapterId).then(setList); }, [uid, workId, chapterId]);
  if (open) return <NativeSheet title={new Date(open.at).toLocaleString()} close={() => setOpen(null)}>
    <Text style={{ color: '#ab9981', fontFamily: f.body, marginBottom: 10 }}>{open.words.toLocaleString()} words · {(() => { const d = changeSize(open.text, current); return `${d.added} added and ${d.removed} removed since`; })()}</Text>
    <Rendered text={open.text} palette={readerPalettes.night} size={15} />
    {!readOnly ? <Button title="Restore this version" onPress={() => Alert.alert('Restore this version?', 'Your current text becomes an undo step, so you can still go back.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Restore', onPress: () => onRestore(open) }])} /> : null}
  </NativeSheet>;
  return <NativeSheet title="Version history" close={close}>
    {list === null ? null : list.length === 0 ? <Text style={{ color: '#ab9981', fontFamily: f.body }}>Each time you save, a version is kept here on this device (the last 25).</Text> : list.map((s, i) => <Pressable key={s.at} accessibilityRole="button" onPress={() => setOpen(s)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#ffffff10' }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: s.label ? '#5fd38d' : i === 0 ? '#e4b957' : '#74634d' }} />
      <View style={{ flex: 1 }}><Text style={{ color: '#f5ede0', fontFamily: f.semibold }}>{new Date(s.at).toLocaleString()}{s.label ? ` · ${s.label}` : ''}</Text><Text style={{ color: '#ab9981', fontFamily: f.body, fontSize: 12 }}>{s.words.toLocaleString()} words · {s.title || 'Untitled'}</Text></View>
      <Ionicons name="chevron-forward" size={16} color="#74634d" />
    </Pressable>)}
  </NativeSheet>;
}

const KINDS: { kind: BibleKind; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [{ kind: 'character', label: 'Characters', icon: 'person-outline' }, { kind: 'place', label: 'Places', icon: 'map-outline' }, { kind: 'lore', label: 'Lore', icon: 'book-outline' }, { kind: 'plot', label: 'Plot', icon: 'git-branch-outline' }];

function BibleSheet({ uid, workId, text, readOnly, close }: { uid: string; workId: string; text: string; readOnly: boolean; close: () => void }) {
  const [entries, setEntries] = useState<BibleEntry[] | null>(null), [kind, setKind] = useState<BibleKind>('character'), [editing, setEditing] = useState<BibleEntry | null>(null);
  useEffect(() => { void readBible(uid, workId).then(setEntries); }, [uid, workId]);
  const persist = (next: BibleEntry[]) => { setEntries(next); void saveBible(uid, workId, next).catch(e => Alert.alert('Couldn’t save', readableError(e))); };
  const here = new Set(mentioned(entries ?? [], text).map(e => e.id));
  const field = { color: '#f5ede0', fontFamily: f.body, fontSize: 15, borderRadius: 14, borderWidth: 1, borderColor: '#34291b', padding: 12, backgroundColor: '#0c0a07' } as const;
  if (editing) return <NativeSheet title={editing.name || 'New entry'} close={() => setEditing(null)}>
    <View style={{ gap: 10 }}>
      <TextInput value={editing.name} onChangeText={name => setEditing({ ...editing, name })} maxLength={80} autoFocus={!editing.name} placeholder="Name" placeholderTextColor="#74634d" accessibilityLabel="Name" style={field} editable={!readOnly} />
      <TextInput value={editing.detail} onChangeText={detail => setEditing({ ...editing, detail })} maxLength={4000} multiline placeholder="Looks, voice, secrets, history, rules…" placeholderTextColor="#74634d" accessibilityLabel="Details" style={[field, { minHeight: 160, textAlignVertical: 'top' }]} editable={!readOnly} />
      {!readOnly ? <Button title="Save entry" disabled={!editing.name.trim()} onPress={() => { const e = { ...editing, name: editing.name.trim(), updatedAt: new Date().toISOString() }; persist([e, ...(entries ?? []).filter(x => x.id !== e.id)]); setEditing(null); }} /> : null}
      {!readOnly && entries?.some(x => x.id === editing.id) ? <Button secondary title="Delete entry" onPress={() => { persist((entries ?? []).filter(x => x.id !== editing.id)); setEditing(null); }} /> : null}
    </View>
  </NativeSheet>;
  const shown = (entries ?? []).filter(e => e.kind === kind).sort((a, b) => Number(here.has(b.id)) - Number(here.has(a.id)) || a.name.localeCompare(b.name));
  return <NativeSheet title="Story bible" close={close}>
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>{KINDS.map(k => <Pressable key={k.kind} accessibilityRole="button" accessibilityState={{ selected: kind === k.kind }} onPress={() => setKind(k.kind)} style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 9, borderRadius: 14, backgroundColor: kind === k.kind ? '#e4b95722' : '#211b13', borderWidth: 1, borderColor: kind === k.kind ? '#e4b957' : '#34291b' }}><Ionicons name={k.icon} size={16} color={kind === k.kind ? '#e4b957' : '#ab9981'} /><Text style={{ color: kind === k.kind ? '#e4b957' : '#ab9981', fontFamily: f.semibold, fontSize: 10 }}>{k.label}</Text></Pressable>)}</View>
      {shown.length === 0 ? <Text style={{ color: '#ab9981', fontFamily: f.body }}>Keep names, looks, rules and timelines in one place so chapter 80 still matches chapter 3. Kept on this device for this work.</Text> : null}
      {shown.map(e => <Pressable key={e.id} accessibilityRole="button" onPress={() => setEditing(e)} style={{ padding: 13, borderRadius: 14, backgroundColor: '#211b13', borderWidth: 1, borderColor: here.has(e.id) ? '#e4b95788' : '#34291b', gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={{ flex: 1, color: '#f5ede0', fontFamily: f.semibold }}>{e.name}</Text>{here.has(e.id) ? <Text style={{ color: '#e4b957', fontFamily: f.semibold, fontSize: 10 }}>IN THIS CHAPTER</Text> : null}</View>
        {e.detail ? <Text numberOfLines={3} style={{ color: '#ab9981', fontFamily: f.body, fontSize: 13 }}>{e.detail}</Text> : null}
      </Pressable>)}
      {!readOnly ? <Button title={`+ Add ${KINDS.find(k => k.kind === kind)!.label.toLowerCase().replace(/s$/, '')}`} onPress={() => setEditing({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, kind, name: '', detail: '', updatedAt: '' })} /> : null}
    </View>
  </NativeSheet>;
}
