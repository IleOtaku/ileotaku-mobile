import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { addDoc, collection } from 'firebase/firestore';
import { openBrowserAsync } from 'expo-web-browser';
import Constants from 'expo-constants';
import { firebase } from '@/lib/firebase';
import { useSession } from '@/providers/Session';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { FilterChip } from '@/components/FilterChip';
import { Button, Field, Label, type } from '@/components/ui';
export default function Support() {
  const { user } = useSession(), c = useColors(), [kind, setKind] = useState<'bug' | 'suggestion' | 'compliment'>('bug'), [description, setDescription] = useState(''), [busy, setBusy] = useState(false), lock = useRef(false);
  async function send() {
    if (lock.current || description.trim().length < 10) return;
    lock.current = true; setBusy(true);
    try {
      await addDoc(collection(firebase().db, 'betaFeedback'), { type: kind, description: description.trim(), page: `native/${Constants.expoConfig?.version || 'unknown'}/support`, uid: user?.uid || null, email: user?.email || null, createdAt: new Date().toISOString(), resolved: false });
      setDescription(''); Alert.alert('Received', 'Your feedback is in IleOtaku’s support inbox. Thank you for helping shape the app.');
    } catch (error) { Alert.alert('Couldn’t send feedback', readableError(error)); }
    finally { lock.current = false; setBusy(false); }
  }
  function open(path: string) { void openBrowserAsync(`https://ileotaku.com/${path}`).catch(error => Alert.alert('Couldn’t open page', readableError(error))); }
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 70 }}><Label>WE’RE LISTENING</Label><Text style={type.title}>Make this world{'\n'}a little better.</Text><Text style={type.body}>Found a problem or have an idea? This goes straight to the same support inbox as the web app.</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{([{ id: 'bug', label: 'Bug' }, { id: 'suggestion', label: 'Idea' }, { id: 'compliment', label: 'Something good' }] as const).map(item => <FilterChip key={item.id} label={item.label} selected={kind === item.id} onPress={() => setKind(item.id)} />)}</View><Field label="Tell us what happened" value={description} onChangeText={setDescription} maxLength={3000} multiline style={{ minHeight: 150, textAlignVertical: 'top' }} editable={!busy} placeholder="What were you trying to do, and what happened instead?" /><Text style={type.small}>Include steps to reproduce a bug. Leave out passwords, payment details and private message contents.</Text><Button title="Send feedback" onPress={() => { void send(); }} loading={busy} disabled={description.trim().length < 10} /><View style={{ borderTopWidth: 1, borderColor: c.border, paddingTop: 24, gap: 12 }}><Label>HELP & YOUR RIGHTS</Label>{[{ label: 'Help centre', path: 'help' }, { label: 'Contact IleOtaku', path: 'contact' }, { label: 'Privacy policy', path: 'privacy' }, { label: 'Terms & community rules', path: 'terms' }, { label: 'Account deletion', path: 'delete-account' }].map(link => <Button key={link.path} secondary title={link.label} onPress={() => link.path === 'delete-account' ? router.push('/delete-account') : open(link.path)} />)}</View></ScrollView>;
}
