import { browser } from 'wxt/browser';
import { hasAllSitesAccess } from '@/dom/all-sites';

export const allSitesAccess = $state<{ granted: boolean | null }>({ granted: null });

/** Set while the options switch itself is revoking, so that removal is not treated as external. */
let userRevoke = false;

export function beginUserRevoke(): void {
  userRevoke = true;
}

/** True once, when the reader just turned the all-sites switch off. */
export function consumeUserRevoke(): boolean {
  if (!userRevoke) return false;
  userRevoke = false;
  return true;
}

export async function refreshAllSitesAccess(): Promise<void> {
  allSitesAccess.granted = await hasAllSitesAccess();
}

export function trackAllSitesAccess(): () => void {
  void refreshAllSitesAccess();
  const onChanged = () => {
    void refreshAllSitesAccess();
  };
  // Android may not deliver permissions.onRemoved. Recheck when the page is shown again.
  const onVisible = () => {
    if (document.visibilityState !== 'visible') return;
    void refreshAllSitesAccess();
  };
  browser.permissions.onAdded?.addListener(onChanged);
  browser.permissions.onRemoved?.addListener(onChanged);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    browser.permissions.onAdded?.removeListener(onChanged);
    browser.permissions.onRemoved?.removeListener(onChanged);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
