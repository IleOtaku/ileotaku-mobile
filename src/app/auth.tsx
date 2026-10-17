import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { sendPasswordResetEmail } from 'firebase/auth';
import { firebase } from '@/lib/firebase';
import { signIn, signUp } from '@/lib/auth';
import { readableError } from '@/lib/policy';
import { Button, Field, Label, type } from '@/components/ui';
import { colors as c, fonts as f } from '@/lib/theme';
export default function Auth() {
  const [mode, setMode] = useState<'in' | 'up'>('in'), [name, setName] = useState(''), [identifier, setIdentifier] = useState(''), [password, setPassword] = useState(''), [handle, setHandle] = useState(''), [birthYear, setBirthYear] = useState(''), [agreed, setAgreed] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  async function submit() {
    setBusy(true); setError(''); setMessage('');
    try {
      if (mode === 'up') { if (!agreed) throw new Error('Agree to the Terms and Privacy Policy to continue.'); await signUp(name, identifier, password, handle, Number(birthYear)); }
      else await signIn(identifier, password);
      router.back();
    } catch (e) { setError(readableError(e)); } finally { setBusy(false); }
  }
  async function reset() {
    if (!identifier.includes('@') || identifier.startsWith('@')) { setError('Enter your email address to reset your password.'); return; }
    setBusy(true); setError('');
    try { await sendPasswordResetEmail(firebase().auth, identifier.trim()); setMessage('If this email has an account, a reset link is on its way.'); }
    catch (e) { setError(readableError(e)); } finally { setBusy(false); }
  }
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 28, gap: 24, paddingBottom: 50 }}><Label>YOUR WORLD. YOUR PEOPLE.</Label><Text style={[type.title, { fontSize: 36, lineHeight: 42 }]}>{mode === 'in' ? 'Welcome\nhome.' : 'Find your\npeople.'}</Text><Text style={type.body}>One IleOtaku account. All your stories, saves and progress, wherever you are.</Text>
    <View style={{ gap: 17 }}>{mode === 'up' && <><Field label="Your name" value={name} onChangeText={setName} textContentType="name" editable={!busy} /><Field label="Username" value={handle} onChangeText={setHandle} autoCapitalize="none" autoCorrect={false} maxLength={20} editable={!busy} /></>}
    <Field label={mode === 'in' ? 'Email or username' : 'Email address'} value={identifier} onChangeText={setIdentifier} autoCapitalize="none" autoCorrect={false} keyboardType={mode === 'up' ? 'email-address' : 'default'} textContentType="username" editable={!busy} />
    <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry textContentType={mode === 'in' ? 'password' : 'newPassword'} editable={!busy} />
    {mode === 'up' && <><Field label="Birth year" value={birthYear} onChangeText={setBirthYear} keyboardType="number-pad" maxLength={4} placeholder="e.g. 2005" editable={!busy} /><Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed(!agreed)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 44 }}><View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: c.gold, backgroundColor: agreed ? c.gold : 'transparent' }} /><Text style={[type.small, { flex: 1 }]}>I agree to IleOtaku’s Terms and Privacy Policy.</Text></Pressable><View style={{ flexDirection: 'row', gap: 24 }}><Pressable onPress={() => { void openBrowserAsync('https://ileotaku.com/terms'); }}><Text style={[type.small, { color: c.gold }]}>Read Terms</Text></Pressable><Pressable onPress={() => { void openBrowserAsync('https://ileotaku.com/privacy'); }}><Text style={[type.small, { color: c.gold }]}>Read Privacy Policy</Text></Pressable></View></>}
    {error ? <Text accessibilityRole="alert" style={[type.body, { color: c.danger }]}>{error}</Text> : null}{message ? <Text style={[type.body, { color: c.green }]}>{message}</Text> : null}
    <Button title={mode === 'in' ? 'Step inside' : 'Create your account'} onPress={() => { void submit(); }} loading={busy} disabled={!identifier.trim() || !password || (mode === 'up' && (!agreed || !name || !handle || !birthYear))} />
    {mode === 'in' && <Pressable accessibilityRole="button" disabled={busy} onPress={() => { void reset(); }} style={{ alignItems: 'center', padding: 10 }}><Text style={{ color: c.muted, fontFamily: f.body, fontSize: 12 }}>Forgot your password?</Text></Pressable>}
    </View><Button secondary title={mode === 'in' ? 'New here? Join IleOtaku' : 'Already have an account? Sign in'} disabled={busy} onPress={() => { setMode(mode === 'in' ? 'up' : 'in'); setError(''); setMessage(''); }} /></ScrollView></KeyboardAvoidingView>;
}
