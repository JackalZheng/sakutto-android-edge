<script lang="ts">
  import { onMount } from 'svelte';
  import InfoIcon from '@lucide/svelte/icons/info';
  import { t } from '@/shared/i18n';
  import { allSitesAccess, beginUserRevoke, trackAllSitesAccess } from './all-sites-access.svelte';
  import {
    requestAllSitesAccess,
    revokeAllSitesAccess,
    syncAllSitesContentScripts,
  } from '@/dom/all-sites';

  interface Props {
    onPermissionDenied?: () => void;
  }

  let { onPermissionDenied }: Props = $props();

  let allSitesDenied = $state(false);

  function setAllSites(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    allSitesDenied = false;
    void (async () => {
      // User gesture: requestAllSitesAccess must call permissions.request with no prior pause.
      if (input.checked) {
        const granted = await requestAllSitesAccess();
        if (!granted) {
          input.checked = false;
          allSitesAccess.granted = false;
          allSitesDenied = true;
          onPermissionDenied?.();
          return;
        }
        // The control stands for working all-sites access: report it on only once the
        // registration for future pages has actually completed.
        await syncAllSitesContentScripts();
        allSitesAccess.granted = true;
        return;
      }
      // Removes only the two broad origins; site, mail, caption, and local-server origins stay.
      // Mark this as the reader's own uncheck before the await, so onRemoved does not also
      // treat it as a removal from Edge's extension settings.
      beginUserRevoke();
      await revokeAllSitesAccess();
      await syncAllSitesContentScripts();
      allSitesAccess.granted = false;
    })();
  }

  onMount(trackAllSitesAccess);
</script>

<label class="setting" id="all-sites">
  <span class="setting-text">
    <span class="setting-label" id="all-sites-label">{t('allSitesSetting')}</span>
    <span class="setting-desc">{t('allSitesSettingHelp')}</span>
  </span>
  <input
    id="all-sites-switch"
    class="switch"
    type="checkbox"
    role="switch"
    aria-labelledby="all-sites-label"
    data-sakutto="all-sites"
    checked={allSitesAccess.granted === true}
    onchange={setAllSites}
  />
</label>
{#if allSitesDenied}
  <p class="setting-status" role="status" data-sakutto="all-sites-denied">
    <InfoIcon size={16} strokeWidth={1.75} />
    <span>{t('allSitesPermissionDenied')}</span>
  </p>
{/if}
