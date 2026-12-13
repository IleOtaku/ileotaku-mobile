import { Redirect } from 'expo-router';

/** Collections and reading lists are the same shelves (Firestore `collections`); the reading-list screens show them. */
export default function Collections() {
  return <Redirect href="/reading-lists" />;
}
