import Constants from 'expo-constants';
/** Fail closed if a manifest does not explicitly permit direct-distribution checkout. */
export const storeDistribution = Constants.expoConfig?.extra?.distribution !== 'direct';
export const appleSignInEnabled = Constants.expoConfig?.extra?.appleSignInEnabled === true;
export function requireDirectCommerce() {
  if (storeDistribution) throw Error('Purchases are not offered in this store version.');
}
