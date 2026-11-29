<script lang="ts">
  import { hasBuiltInTranslatorUi } from '@/shared/browser';
  import { t } from '@/shared/i18n';
  import {
    CHROME_ONLY_LANGUAGES,
    JA_EASY_TARGET,
    SUPPORTED_LANGUAGES,
    isChromeOnlyLanguage,
    isTargetLanguage,
    type TargetLanguage,
  } from '@/shared/languages';
  import { displayTargetLanguage } from './language-label';

  interface Props {
    value: string;
    uiLanguage: string;
    onChange: (language: TargetLanguage) => void;
    /** Reads as one line, "Translate to [select]", instead of a label above the select. */
    sentence?: boolean;
  }

  let { value, uiLanguage, onChange, sentence = false }: Props = $props();

  /** Stands in for the select so the sentence can be split around it in any word order. */
  const LANGUAGE_MARK = '\uE000';
  const [sentenceBefore = '', sentenceAfter = ''] = t('translateToLanguage', [LANGUAGE_MARK])
    .split(LANGUAGE_MARK)
    .map((part) => part.trim());

  const languages = [
    ...SUPPORTED_LANGUAGES.slice(0, 1),
    JA_EASY_TARGET,
    ...SUPPORTED_LANGUAGES.slice(1),
    ...(hasBuiltInTranslatorUi() ? CHROME_ONLY_LANGUAGES : []),
  ];

  function update(event: Event) {
    const select = event.currentTarget as HTMLSelectElement;
    if (!isTargetLanguage(select.value)) return;
    onChange(select.value);
  }
</script>

{#snippet options()}
  {#each languages as language (language)}
    <option value={language}>
      {displayTargetLanguage(language, uiLanguage)}{isChromeOnlyLanguage(language)
        ? t('chromeOnlySuffix')
        : ''}
    </option>
  {/each}
{/snippet}

{#if sentence}
  <div class="sentence">
    {#if sentenceBefore}<span>{sentenceBefore}</span>{/if}
    <select {value} aria-label={t('targetLanguageLabel')} onchange={update}>
      {@render options()}
    </select>
    {#if sentenceAfter}<span>{sentenceAfter}</span>{/if}
  </div>
{:else}
  <label class="field">
    <span>{t('targetLanguageLabel')}</span>
    <select {value} onchange={update}>
      {@render options()}
    </select>
  </label>
{/if}

<style>
  .field {
    display: grid;
    gap: var(--space-1);
  }

  .field > span {
    color: var(--muted);
    font-size: 11px;
    font-weight: 600;
  }

  select {
    width: 100%;
    padding: 7px 9px;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--surface);
    color: var(--text);
  }

  .sentence {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: 34px;
  }

  .sentence span {
    flex: none;
    white-space: nowrap;
  }

  .sentence select {
    flex: 1 1 auto;
    width: 0;
    min-width: 0;
    min-height: 34px;
    padding: 4px 8px;
    font-weight: 600;
  }
</style>
