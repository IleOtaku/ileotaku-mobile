export const googleSignInAvailable = false;
export async function googleIdToken(): Promise<string | null> {
  throw new Error('Open the installed IleOtaku app to continue with Google.');
}
