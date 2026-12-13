import { Redirect, useLocalSearchParams } from 'expo-router';

/** Old and web-style collection links open the reading-list screen for the same shelf. */
export default function CollectionLink() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: '/reading-list/[id]', params: { id } }} />;
}
