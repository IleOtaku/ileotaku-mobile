import { Platform } from 'react-native';
import settings from '../../config/google.public.json';

export const googleSignInAvailable = Platform.OS === 'android' || (Platform.OS === 'ios' && !!settings.iosClientId);
let configured = false;
export async function googleIdToken(): Promise<string | null> {
  if (!googleSignInAvailable) throw new Error('Google sign-in is not available on this device yet.');
  // Load the native module only when requested, keeping app launch independent of Google services.
  const { GoogleOneTapSignIn: google, isSuccessResponse, isCancelledResponse, isErrorWithCode, statusCodes } = await import('react-native-nitro-google-signin');
  try {
    if (!configured) {
      google.configure({ webClientId: settings.webClientId, ...(settings.iosClientId ? { iosClientId: settings.iosClientId } : {}), offlineAccess: false, autoSelectOnSignIn: false });
      configured = true;
    }
    if (Platform.OS === 'android') await google.checkPlayServices(true);
    // An explicit account picker also lets readers safely choose another Google account.
    const response = await google.presentExplicitSignIn();
    if (isCancelledResponse(response)) return null;
    if (!isSuccessResponse(response) || !response.data.idToken) throw new Error('Google couldn’t finish signing you in. Please try again.');
    return response.data.idToken;
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) return null;
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) throw new Error('Update Google Play services on your phone, then try again.');
      if (error.code === statusCodes.DEVELOPER_ERROR) throw new Error('Google sign-in isn’t ready for this app version. You can sign in with your email or username.');
      if (error.code === statusCodes.IN_PROGRESS) throw new Error('A Google sign-in is already open. Finish or close it first.');
      throw new Error('Couldn’t connect to Google. Check your connection and try again.');
    }
    throw error;
  }
}
