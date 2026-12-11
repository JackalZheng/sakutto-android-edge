# Changelog

Release sections are added by `pnpm release`. Each section lists commit subjects since the previous `vX.Y.Z` tag.

## [1.4.1] - 2026-12-11

### Fixed

- A translation whose inline tags (links, bold, code) came back missing, repeated or out of order is no longer saved in the translation cache, so it is not shown again on the next visit. Cached translations from earlier versions are not reused (new cache key format).
- Glossary terms that a model copied into the translation without translating them, and terms the Chrome translator never sees, are replaced by your glossary translation after the answer finishes. Inline tags are never changed.

## [1.4.0] - 2026-12-10

### Changed

- Syncs upstream jammaru/sakutto v1.14.0 plus upstream main up to 4132e4b: seven-page settings, closable top bar, faster page translation, smoother long documents, PDF and caption fixes, YouTube caption fixes, an Ollama preset, GitHub PDF links, non-CJK fixes, WebGPU and CPU WASM speedups with 4-slot CPU decoding, GitHub comment-only translation, and cold-start improvements.
- Keeps every Android Edge feature from 1.2.1 and 1.3.0 (touch UI, floating button, six on-device models, Adreno WebGPU profiles, Edge packaging).
- Desktop Edge: the floating widget on every page switch (see below).
- The floating button, the selection translate icon, and the input translation button are semi-transparent (60 %) until hovered, touched or focused, so they cover less of the page.
- Windows contrast themes show those buttons fully opaque.

### Fixed

- Desktop Edge with an Intel, AMD or NVIDIA GPU: translating with WebGPU no longer crashes with "Writable storage buffer binding aliasing" and "RuntimeError: unreachable". A prompt longer than four tokens overran a scratch buffer (wllama patch 0041). If WebGPU still rejects a command, Sakutto moves to the CPU at once.
- Edge for Android: the shared model folder option is hidden again, and a phone that had chosen it goes back to browser storage, so the model downloads. Android has no lasting folder permission for the engine page that downloads the model.

## [1.3.0] - 2026-11-24

### Notes

- 1.3.0 is the first store release after 1.2.1. It folds in the unreleased 1.3.0 / 1.3.1 development builds (the version number stays 1.3.0).

### Features

- Settings → Model: all six translation models can be downloaded, switched and deleted, listed by file size: Qwen3 0.6B (397 MB, Apache-2.0), **PLaMo 3 Translate 0.8B** (573 MB, PLaMo Community License, default), Gemma 3 1B IT (806 MB, Gemma Terms of Use), Qwen3 1.7B (1.11 GB, Apache-2.0), Hy-MT2 1.8B (1.13 GB, Apache-2.0) and PLaMo 3 Translate 2B (1.81 GB). Each entry shows its size, license link, a short description, and whether it is downloaded or in use. The chosen model is remembered across restarts. Edge for Android offers every model; the ones over 1 GB run on the CPU there (see Bug Fixes).
- Every model gets a production translation prompt: PLaMo's PFML3; Qwen3 (ChatML, thinking off) and Gemma 3 turns with any supported source/target language, Japanese polite/plain style and glossary terms (page context is left out for these small chat models: it made them translate it); Hy-MT2's model-card templates (Chinese or English instruction, terminology and context forms). Each format has its own stop tokens, and stray `<think>` blocks or control tokens are stripped from the output.
- Qwen3 0.6B / 1.7B and Gemma 3 1B are labelled **GPU experimental**: on an Adreno GPU, Automatic runs them on the CPU (they drift from the CPU result there); choosing GPU (WebGPU) still runs them on the GPU for testing. A broken-output verdict for one of them does not keep PLaMo or Hy-MT2 off the GPU.
- Settings → Adreno GPU profile now offers six profiles built from the GPU harness setups that translated correctly on the test phone, each with its recommendation under the selector (zh-TW, en, zh-CN, ja, ko; English elsewhere): Optimized (recommended, r6-r4), q4_K kernel only (q4v2-r4), Round 6 with 2 rows (r6), Low memory (r6-r4 with 1 slot / n_ctx 1024), Compatible (round 5) and Round 4 fallback. The subgroup profiles that garble on Adreno are not offered. The selector appears when WebGPU is chosen, or under Automatic on an Adreno GPU.

### Improvements

- WebGPU on Adreno is now faster than the CPU, and Automatic uses it. The new default Adreno profile (Optimized) adds round-6 kernels: a q4_K mat-vec with 16-byte loads and 4 rows per thread group, a fused gate+up mat-vec + SwiGLU, and a fused RMS_NORM+MUL+ADD(+RMS_NORM+MUL) chain (decode kernels per token 355 → 277). On a POCO F5 Pro (Adreno 730, PLaMo 3 0.8B, one paragraph, warm) a translation took 2.25 s (decode 22.2 tokens/s) vs 2.91 s on the CPU (17.3 tokens/s) and 2.69 s with the 1.3.0 GPU kernels (15.9 tokens/s). (#18)
- On Adreno (Edge for Android and Windows on Snapdragon), Automatic now picks WebGPU with the Adreno profile. Other Android GPUs still use the CPU under Automatic; other desktop GPUs are unchanged.
- Adreno GPU profile: Optimized (recommended) = round 6; **Compatible (round 5)** = the 1.3.0 Optimized settings, as a fallback. The Hybrid option (half the layers on the GPU) is removed: it was slower than full GPU in every phone run and once stalled for 41 s. A saved Hybrid choice becomes Optimized; a saved Round-4 compatible choice now means round 5.
- The "WebGPU produced garbled text" flag is now kept per extension version. A flag stored by 1.3.0 or earlier no longer keeps Automatic off the GPU after the update; if the new kernels garble text too, the output guard moves to the CPU again and remembers it for this version (choose GPU (WebGPU) to retry).
- Debug build only: the GPU perf sweep no longer runs per-op timing (it crashed the page on the phone) or the hybrid configs; per-op timing is an opt-in checkbox for a single breakdown. The translation-run harness gains `gpu-release` (the 1.3.1 Adreno default tokens).

### Bug Fixes

- The popup's **Translate this page** did nothing on a page where the content script was already running (Muse, desktop Chromium; `page:state` stayed inactive with no error). Page commands from the popup and the context menu went through the keyboard-shortcut gate, which treated the empty Edge binding as a key cleared by the user. Commands now carry their source, and only a browser keyboard command is gated.
- The Edge package declares the Alt+A / Alt+B / Alt+S / Alt+T suggested keys again, the same as Chrome (desktop Edge and Chromium bind them at install; Edge for Android ignores `commands`).
- Qwen3 / Gemma 3 / Hy-MT2 translated some blocks two or three times (reported with Qwen3 0.6B on a phone). Short blocks were packed one per line; Qwen3 0.6B lost the line count (and answered in Japanese), so each line was translated again on its own, and a block with a link was then translated a third time because the chat models drop the inline `<i1>` tags. Only PLaMo gets packed requests and the tags now; the chat models get one plain block per request, and a plain answer for a tagged block is painted without another pass.
- Edge for Android: Hy-MT2 1.8B and PLaMo 3 Translate 2B closed the engine while loading on WebGPU on a POCO F5 Pro; both run fine on the CPU there. Measured llama.cpp buffers (with the phone's 128 MiB storage-binding limit): PLaMo 3 0.8B ~0.7 GiB, Hy-MT2 ~1.32 GiB, PLaMo 3 2B ~1.92 GiB, and on Adreno the GPU buffers come out of the same RAM as the page. On a phone, models over 1 GB (Qwen3 1.7B, Hy-MT2 1.8B, PLaMo 3 2B) now run on the CPU under Automatic and an explicit WebGPU choice alike (the settings say so), and load with one slot, n_ctx 1024 and a 128-token batch on every attempt. PLaMo 3 2B can be downloaded and used on a phone again. A load that closes the engine page is detected by the next one: a crash on WebGPU keeps the model and runs it on the CPU from then on (choosing WebGPU again in the settings retries the GPU); only a crash on the CPU switches back to PLaMo 3 0.8B. The model list explains which one happened.
- Debug harness: a **Titles vs paragraph (CPU vs GPU)** comparison runs the production pipeline on 12 short titles (packed, and one request each as headings) and on one paragraph, on cpu, cpu-2-slot, gpu-r6-r4 (1 slot), gpu-r6-r4-2-slot and gpu-r6-r4-4-slot, and reports the wall time and every request's ttft. The harness WebGPU configs on Adreno now use the production slot count (they ran 4 before).
- One slot on a phone. The POCO F5 Pro harness showed multi-slot slower on the CPU and on WebGPU (Gemma 3 1B, titles one request each: 1 slot 14.7 s, 2 slots 31.8 s on the GPU; CPU 15.1 s vs 33.2 s): Adreno ran the slots one after the other, and with several slots every title prefilled the whole prompt again (no prefix cache). Every Adreno profile now runs 1 slot with n_ctx 2048 (Low memory: n_ctx 1024), and an explicit WebGPU choice on another phone GPU runs 1 slot too. Desktop GPUs keep 4 (or 16) slots.
- Page scheduling no longer depends on the backend: the page looks 2 screens ahead on every backend (the CPU tiers looked 1 or 0.5), and keeps 3 requests in flight for a one-slot engine (GPU 32 / CPU 2 before; a multi-slot desktop GPU keeps 32). A block that scrolls into view takes over a prefetched request that has not started streaming.

### Features (1.3.0 development build)

- Settings: the performance mode is now **Compute backend**, with Automatic (recommended), GPU (WebGPU) and CPU. The diagnostics list shows the detected GPU (vendor, architecture and adapter name) next to the active backend.
- Settings: on Qualcomm Adreno GPUs (Edge for Android, Windows on Snapdragon) a new **Adreno GPU profile** selector picks how WebGPU runs: Optimized (recommended; batched mat-vec for prompts up to 64 tokens), Round-4 compatible (the phone-tested settings without batched mat-vec), or Hybrid (about half the layers on the GPU, the rest on the CPU). Each option has a short description. The profile applies only when the compute backend is GPU (WebGPU). (#16)

### Improvements (1.3.0 development build)

- WebGPU on Adreno now runs a tuned kernel set by default: no subgroups, 64-wide mat-vec, a SOFT_MAX shader without the workgroup cache, a 128-wide row reduction, batched mat-vec for 5–64 token prompts, and 16 kernels per submit. An explicit GPU choice on Adreno uses 1 slot and n_ctx 2048 (2 slots in the development builds); flash attention stays off there. Other GPUs keep the upstream defaults. (#14, #16)
- On Adreno, Automatic picks the CPU for now. On a POCO F5 Pro (Adreno 7xx, PLaMo 3 0.8B) a paragraph took about 2.52 s on the CPU, 3.77 s on WebGPU with the round-4 kernels and 3.28 s in the hybrid setup. GPU (WebGPU) stays selectable.
- If WebGPU fails to start, loses the device, or produces garbled text, Sakutto moves to the CPU and remembers it until you choose GPU (WebGPU) again in the settings.
- The release package no longer ships the GPU test harness page or the `test-backend-ops` build of the runtime (about 1.2 MB smaller per wasm). `pnpm build:wllama:debug` and `pnpm build:debug` still build them for diagnostics.

### Bug Fixes

- Chrome and Edge: the engine (offscreen document) now reads the stored compute backend, Adreno profile and broken-GPU flag through the background. Before, the offscreen document had no storage access, so a saved CPU/GPU choice only took effect after it was changed again in the settings.
- WebGPU on Adreno no longer produces wrong text from the Q6_K mat-vec and SOFT_MAX kernels. (#16)

### Known issues (1.3.0 development build)

- Qwen3 and Gemma 3 (GPU harness models only, not shipped in the translator) still drift from the CPU output on WebGPU for some prompts (Qwen3 on short prompts, Gemma on long ones). They are labelled “GPU experimental” in the debug harness. PLaMo 3 matches the CPU.
- GPU speed on Adreno has only been measured with the round-4 kernels; the round-5 batched mat-vec has been validated for correctness on the build machine, not timed on a phone yet.

## [1.2.1] - 2026-11-16

### Bug Fixes

- On Edge for Android, page translation no longer stalls at 0/N: the first-use quality benchmark and the engine warm-up no longer run ahead of a page translation on touch devices, and the progress counter shows partial progress while the first block streams.
- New installs now default the translation target to the browser language instead of Japanese, so a Traditional Chinese browser translates into Traditional Chinese.

### Features

- Mobile gestures for Edge for Android: a floating action button (tap to translate or restore, long-press for the selection or the writing translator), a bilingual toggle on the progress bar, and 44px touch targets for the selection and writing icons. The settings page shows a Gestures section instead of keyboard shortcuts on Android.

### Notes

- The sections above are this Edge fork's own 1.4.0, 1.3.0, and 1.2.1 notes. Upstream jammaru/sakutto history follows and is kept in full, including upstream's own [1.4.0], [1.3.0], and [1.2.1].

## [1.14.0] - 2026-12-08

### Improvements

- **Settings page overhauled.** The options page is now split into seven pages with a sidebar, and each page has its own address so you can open it directly. Site rules are added from a dialog, the model page is grouped into translation, OCR, storage, and engine sections, and the input translation page includes a short guide and a confirmation before it is turned on. (#295, thanks @RateteDev)
- **The page translation bar can now be closed.** The bar at the top of the page has an × button, and the page translation settings include "Show the page translation bar" to bring it back. Hiding it keeps the translated text and hides the normal progress and completion bars in every tab; messages that need attention, such as a missing model or an engine error, still appear and do not show the × button. (#317)
- **Pages translate faster.** Identical text is translated once and shared, completed translations come from a faster cache, prompts with the same beginning reuse the work already done, and visible blocks keep their place ahead of background work. (#306, #307, #308, #310, #316)
- **Translation and OCR stay responsive.** Translation updates share one connection and arrive in small batches, and OCR yields to the page while processing similar text boxes together, so scrolling and controls keep working on long documents. (#309, #312)
- The About page now links to the developer's X account and explains where to send bug reports and feature requests. (#323)

### Bug Fixes

- **PDF: cover text is no longer cut off.** When a cover line is slightly too wide for the page, the text shrinks just enough to keep the last characters visible. (#268)
- **PDF: table footnotes translate as prose.** Small notes below a table are treated as a paragraph instead of table cells, so their translation appears instead of being clipped. (#273)
- **PDF: figure captions stay complete.** Legends, axis labels, and tick marks are left out of caption text, and lines split by the layout are joined again, so captions no longer lose words. (#288, thanks @kiyoka)
- **PDF: no leftover source text at the column edge.** In two-column pages, a thin strip of the original text that could remain beside a translated block is covered to match the paper colour. (#315, thanks @kiyoka)
- **Captions on course and other custom sites no longer appear twice.** When a site draws its own caption line, the original line is hidden while the translation is shown, and the site's caption settings, links, and language controls keep working. (#293)

### Thanks

- @kiyoka — PDF figure captions and column-edge source cleanup (#288, #315)
- @RateteDev — options page navigation and layout (#295)

### 日本語

- **設定画面を大幅に改善しました。** 設定画面はサイドバー付きの7ページに分かれ、ページごとのアドレスから直接開けます。サイトごとの設定はダイアログから追加でき、モデルのページは翻訳・文字認識（OCR）・保存・エンジンに分かれ、入力欄の翻訳のページには使い方の案内と、オンにする前の確認が付きました。(#295、@RateteDev さんの貢献)
- **ページ翻訳バーを閉じられるようになりました。** ページ上部のバーに × ボタンが付き、ページ翻訳の設定にある「ページ翻訳バーを表示」で再表示できます。バーを隠しても訳文はそのまま残り、すべてのタブで通常の進捗バーと完了バーが非表示になります。モデル未選択やエンジンのエラーなど、確認が必要な案内は × ボタンを出さずに表示されます。(#317)
- **ページの翻訳が速くなりました。** 同じテキストは1回だけ翻訳して共有し、翻訳済みの文は速いキャッシュから返し、先頭が共通するプロンプトは処理を再利用し、画面に見えているブロックを背景の処理より優先します。(#306、#307、#308、#310、#316)
- **翻訳中も OCR 中も操作しやすくなりました。** 翻訳の更新は1本の接続にまとめて小さな単位で届き、OCR はページに処理を譲りながら似た大きさの文字領域をまとめて処理するため、長い文書でもスクロールや操作が止まりにくくなります。(#309、#312)
- 「Sakutto について」に、開発者の X アカウントへのリンクと、不具合報告・ご要望の送り先の案内を追加しました。(#323)
- **PDF: 表紙の文字が欠けなくなりました。** 表紙の行末で文字幅がわずかに超えるときは文字を少し縮め、最後の文字まで表示されます。(#268)
- **PDF: 表の脚注が本文として翻訳されます。** 表の下にある小さな注記を表のセルではなく段落として扱うため、訳文が欠けずに表示されます。(#273)
- **PDF: 図のキャプションが最後まで表示されます。** 凡例・軸ラベル・目盛りをキャプションの文字から外し、レイアウトで分断された行をつなぎ直すため、説明の語が欠けなくなります。(#288、@kiyoka さんの貢献)
- **PDF: 段の端に原文が残りません。** 2段組みのページで、訳文のブロックの横に残ることがあった原文の細い部分を、紙の色に合わせて覆います。(#315、@kiyoka さんの貢献)
- **講座などの独自の字幕を持つページで、字幕が二重に表示されなくなりました。** サイトが独自に字幕を描画しているときは、訳文の表示中に元の字幕行を隠します。サイトの字幕設定・リンク・言語の切り替えはそのまま使えます。(#293)
- 謝辞: このリリースに貢献してくださった @kiyoka さん（#288、#315）、@RateteDev さん（#295）、ありがとうございました。

## [1.13.3] - 2026-12-05

### Bug Fixes

- **YouTube captions keep translating after an ad.** When an ad ends, the translated captions resume from the main video instead of staying in the original language. (#292)

### 日本語

- **YouTube の広告が終わった後も字幕の翻訳が続きます。** 広告が終わると、本編の再生位置に合わせて訳文の表示が再開し、原文のまま止まることがなくなりました。(#292)

## [1.13.2] - 2026-12-05

### Bug Fixes

- **YouTube ads no longer show main-video captions.** While an ad is playing, the caption overlay stays hidden and does not translate or advance the main video's captions. When the ad ends, captions resume from the main video's playhead. (#291)

### 日本語

- **YouTube の広告中に本編の字幕が表示されなくなりました。** 広告の再生中は字幕オーバーレイを表示せず、本編の字幕を翻訳・進行しません。広告が終わると、本編の再生位置に合わせて字幕が再開します。(#291)

## [1.13.1] - 2026-12-05

### Improvements

- **Ollama preset for the local server.** The experimental local server now offers an Ollama preset for the default local address. Sakutto detects Ollama on its standard port and uses its native API, and the settings show the exact `OLLAMA_ORIGINS` value to allow if Ollama rejects the extension. (#289)

### Bug Fixes

- **YouTube captions translate again.** Recent versions could leave captions in the original language. Translations now appear for normal and recorded auto-captions, and a line that cannot be restored no longer stops the following captions. (#290)
- **Overlapping captions keep their words intact.** A mid-word overlap no longer mixes in text from a different caption, and the next caption that starts with the same words keeps its beginning.
- **PDF: small figure labels show their translation.** Labels inside figures that do not fit on one line now use the original width and adjusted line spacing, so their Japanese translation appears instead of staying in the source language. (#285, thanks @kiyoka)
- **PDF: reference titles without quotation marks are translated.** Book titles in references are translated even when they are not quoted, while authors, edition, publisher, year, and DOI stay as they are. (#286, thanks @kiyoka)
- **PDF: section and subsection headings stay separate.** A parent heading and the subsection below it no longer merge into one translated block, so each keeps its own line. (#266, thanks @kiyoka)

### Thanks

- @kiyoka — PDF figure labels, reference titles, and section heading layout (#285, #286, #266)

### 日本語

- **ローカルサーバーに Ollama プリセットを追加しました。** 実験的なローカルサーバーで、既定のローカルアドレス向けの Ollama プリセットを選べます。Sakutto は標準ポートの Ollama を検出して native API を使い、Ollama が拡張機能からの接続を拒否したときは、許可に必要な `OLLAMA_ORIGINS` の値を設定画面に表示します。(#289)
- **YouTube の字幕が再び翻訳されます。** 最近のバージョンでは字幕が原文のまま残ることがありました。通常の自動字幕と録画済みの自動字幕の両方で訳文が表示され、復元できない行があっても後続の字幕は翻訳されます。(#290)
- **重なった字幕の単語が崩れません。** 単語の途中で重なったときに別の字幕のテキストが混ざらず、同じ語で始まる次の字幕は先頭が保たれます。
- **PDF: 図中の小さなラベルの訳文が表示されます。** 1行に収まらない図中のラベルは、元の幅に合わせて行間と文字サイズを調整するため、日本語訳が原文のまま残りません。(#285、@kiyoka さんの貢献)
- **PDF: 引用符のない参考文献の書名も翻訳されます。** 引用符で囲まれていない書名も翻訳され、著者名・版・出版社・年・DOI は原文のまま残ります。(#286、@kiyoka さんの貢献)
- **PDF: 親節と小節の見出しが分かれます。** 親見出しとその直下の小節が一つの訳文にまとまらず、それぞれの行で表示されます。(#266、@kiyoka さんの貢献)
- 謝辞: このリリースに貢献してくださった @kiyoka さん（#285、#286、#266）、ありがとうございました。

## [1.13.0] - 2026-12-04

### Improvements

- **GitHub PDF links now open in the reader.** GitHub `/blob/...pdf` preview URLs are resolved to the raw file before loading, so the PDF opens instead of failing as an HTML page. This uses the existing optional all-sites access; no new install-time permission is requested. (#276)
- **Long selections get a roomier popup.** When a translation is 240 characters or longer and you have not dragged the popup width, it expands up to 44em wide and 640px tall, so long paragraphs need less scrolling. Short translations look the same. (#243, thanks @sabopura)
- **Busy pages translate faster.** Identical strings that are already being translated are shared instead of being sent to the model again, and visible blocks are batched separately from off-screen ones, with off-screen work preempted when you scroll. (#244, #240, thanks @sabopura)
- **Live widgets stop re-translating forever.** Clocks, counters, and other elements that rewrite themselves several times in 15 seconds are treated as live content and left alone until they settle; chat and comment feeds still translate new items. (#242, thanks @sabopura)
- **Narrow windows keep their controls readable.** The page bar wraps instead of clipping, the progress count is a whole number, shortcut names in settings and the compose hint no longer collide or truncate, and the Gmail/Outlook banner keeps its text together. (#250, #251, #253, #248, #247, thanks @sabopura)
- **One site permission at a time.** The popup no longer shows the all-sites prompt while it is asking for mail access, so the panel fits without scrolling. (#252, thanks @sabopura)
- **Dark mode on more pages.** Image translation and shared-folder access follow the system theme. (#249, thanks @sabopura)
- **Deleted site rules stay deleted.** The options page no longer brings back a site rule that was removed while a language migration was being read. (#257)
- **More languages translate completely.** Output budgets and token estimates now follow the target and source language, so Russian, Thai, Telugu, Burmese, and other non-CJK pages stop regenerating or leaving paragraphs in the source language. (#222, thanks @sabopura)
- **Captions keep their context.** Cached translations are keyed by the preceding line, so the same sentence in a different scene gets the translation that fits that scene. (#221, thanks @sabopura)

### Bug Fixes

- **PDF: tables and math keep their layout.** Table backgrounds and rules survive translation, header translations stay inside their cells, centred row-group labels and short prose lines use the width that is actually available, dense math proofs are split into smaller prompts, and numbered equations keep their superscripts and subscripts. (#227, #226, #270, #265, #264, #260, #224, #203, thanks @kiyoka)
- **PDF: references and abstracts read correctly.** Titles keep their quotation marks and punctuation, short author lines are recognized, and the first half of an abstract no longer shrinks. (#233, #225, thanks @kiyoka)
- **PDF: exported text selection lines up.** Selecting or copying text in a translated PDF now follows the visible translated lines instead of collecting at the top-left of the page. (#271, thanks @kiyoka)
- **PDF: hyphenated line endings no longer join columns.** Two-column pages keep their columns apart when a line ends with a hyphen. (#262)
- **Page translation resumes after Back.** Returning to a page with the browser Back button continues the unfinished blocks instead of leaving the bar stuck at "Translated". (#245, thanks @sabopura)
- **Reloading the extension cleans up the page.** Updating or reloading Sakutto while a page is translated removes the old bar, attributes, and listeners, and translating again does not duplicate the UI. (#241, thanks @sabopura)
- **Long translations keep their inline pieces in place.** Code and other untranslated inline pieces no longer jump to the end of a sentence, and paragraphs made of adjacent spans keep their text. (#231, #220, thanks @sabopura)
- **Line-broken text keeps every line.** Bold and linked lines in `<br>`-separated text no longer become empty, and a failed retry no longer leaves the previous translation visible while the new one starts. (#228, #230, thanks @sabopura)
- **Empty pieces fall back to the source.** When part of a paragraph comes back empty, that part now shows its source instead of disappearing. (#229, thanks @sabopura)
- **Nested inline blocks translate once.** Expanded child slots are no longer claimed twice, so "Restore original" removes the translation completely. (#239, thanks @sabopura)
- **Pages with moving iframes keep translating.** Iframes that navigate to another origin no longer stop the scan, and the remaining blocks are sent. (#219, thanks @sabopura)
- **Language detection respects the actual script.** An English paragraph with accents on a page declared as Japanese is translated instead of skipped, and script-share checks no longer misclassify it. (#236, thanks @sabopura)
- **A stopped worker no longer freezes translation.** A heartbeat detects a background worker that stopped responding and lets the page recover instead of staying on "Translating" forever. (#232, thanks @sabopura)
- **Broken model bytes no longer hang the page.** Invalid UTF-8 from the model becomes a replacement character instead of being treated as a lost GPU and retried forever. (#218, thanks @sabopura)
- **YouTube Shorts captions translate.** The Shorts player is detected even when a hidden normal player is still present. (#237, thanks @sabopura)
- **Right-to-left pages keep the popup readable.** The selection popup uses left-to-right layout on RTL pages, while the translated text follows its own language direction. (#238, thanks @sabopura)
- **UI strings are cleaner in every language.** Leftover English and mistranslations in 12 locales are fixed, including list separators and long labels. (#246, thanks @sabopura)

### Libraries

- **npm libraries.** The five `@sakutto/*` libraries (`core`, `models`, `runtime-wllama`, `ocr`, and `pdf`) are now published on npm at the same version as the extension, so other applications can reuse Sakutto's translation, model, OCR, and PDF layout pieces. See the [Libraries section](https://github.com/jammaru/sakutto#libraries) of the README and [npm](https://www.npmjs.com/org/sakutto). The extension remains the main product. (#223, #263, #272)

### Thanks

- @sabopura — selection popup, faster batching, live widgets, UI layout, permissions, dark mode, language budgets, caption context, DOM cleanup, and translation robustness (#243, #244, #240, #242, #250, #251, #253, #248, #247, #252, #249, #222, #221, #245, #241, #231, #220, #228, #230, #229, #239, #219, #236, #232, #218, #237, #238, #246)
- @kiyoka — PDF tables, math, references, abstracts, and exported text selection (#271, #233, #227, #226, #225, #224, #203)

### 日本語

- **GitHub の PDF リンクがリーダーで開くようになりました。** GitHub の `/blob/...pdf` プレビュー URL を取得前に raw ファイルへ解決するため、HTML として失敗せず PDF が開きます。既存の「すべてのサイト」任意許可を使い、インストール時に新しい権限は求めません。(#276)
- **長い選択翻訳のポップアップが広くなりました。** 訳文が240文字以上で、幅をドラッグで指定していないときは、最大幅44em・高さ640pxまで広がり、長い段落でもスクロールが少なくて済みます。短い訳文の見た目は変わりません。(#243、@sabopura さんの貢献)
- **同じ文が多いページの翻訳が速くなりました。** すでに翻訳中の同じ文はモデルへ送らずに共有し、画面内の段落は画面外と分けてまとめ、スクロールすると画面外の処理を後回しにして、画面内を優先します。(#244、#240、@sabopura さんの貢献)
- **毎秒変わる部品で再翻訳が続かなくなりました。** 時計やカウンターなど、15秒以内に3回書き換わる要素は動いている部品として止め、落ち着いてから再開します。チャットやコメントの新しい投稿は今までどおり訳します。(#242、@sabopura さんの貢献)
- **狭い画面でも操作が見やすくなりました。** ページ上部のバーが折り返し、進み具合は整数で表示され、設定のショートカット名・入力中の案内・Gmail と Outlook のバナーが重なったり切れたりしなくなりました。(#250、#251、#253、#248、#247、@sabopura さんの貢献)
- **サイトの許可を1つずつ求めます。** メールへのアクセスを求めている間は「すべてのサイト」の案内を出さないため、ポップアップがスクロールせずに収まります。(#252、@sabopura さんの貢献)
- **画像の翻訳ページとフォルダの許可のページがダークモードに対応しました。** (#249、@sabopura さんの貢献)
- **削除したサイトルールが戻らなくなりました。** 言語の移行を読み込んでいる間に削除したルールを、設定画面が古い内容で復元しなくなりました。(#257)
- **日本語・英語以外の言語でも訳し残しが減りました。** 出力の上限とトークン数の見積もりを訳元・訳先の言語に合わせ、ロシア語・タイ語・テルグ語・ビルマ語などで、生成し直しや原文のまま残る段落がなくなります。(#222、@sabopura さんの貢献)
- **字幕の訳が場面に合うようになりました。** 字幕のキャッシュを直前の行と組にして保存するため、別の場面の同じ文にはその場面に合った訳が返ります。(#221、@sabopura さんの貢献)
- **PDF: 表と数式のレイアウトが保たれます。** 表の背景色と罫線が翻訳後も残り、表の見出しの訳文はセル内に収まり、中央揃えの行ラベルや短い本文行は実際に使える幅で表示されます。数式の多い証明は小さなプロンプトに分け、番号付きの数式は上付き・下付き文字を保ちます。(#227、#226、#270、#265、#264、#260、#224、#203、@kiyoka さんの貢献)
- **PDF: 参考文献と要旨が正しく読めます。** タイトルの引用符と句読点が残り、短い著者行も認識され、要旨の前半だけ訳文が小さくなりません。(#233、#225、@kiyoka さんの貢献)
- **PDF: 書き出した PDF の文字選択位置が合いました。** 訳文を選択・コピーすると、ページ左上に集まらず、表示されている訳文の行に沿って選べます。(#271、@kiyoka さんの貢献)
- **PDF: 行末のハイフンで段がつながりません。** 2段組のページで、左段の行末がハイフンで終わっても右段と結合しません。(#262)
- **「戻る」でページ翻訳が再開します。** 翻訳中にページを離れて戻っても、未訳の部分が続きから訳され、バーが「翻訳しました。」のまま止まりません。(#245、@sabopura さんの貢献)
- **拡張機能の更新・再読み込み後にページがきれいになります。** 古いバーや訳文、属性、リスナーが残らず、もう一度翻訳しても UI が二重になりません。(#241、@sabopura さんの貢献)
- **訳さない部品が文の最後に寄らなくなりました。** `translate="no"` のコードなどが元の位置に残り、要素が空白をはさんで並ぶ段落も空になりません。(#231、#220、@sabopura さんの貢献)
- **改行で分けた本文の各行が残ります。** `<br>` で分けた太字やリンクの行が空にならず、やり直しの途中で失敗した訳が残りません。(#228、#230、@sabopura さんの貢献)
- **空の訳文は原文に戻ります。** 段落の一部の答えが空でも、その部分が消えずに原文が表示されます。(#229、@sabopura さんの貢献)
- **入れ子のインライン要素が二重に訳されません。** 再走査で子要素を二重に拾わず、「原文に戻す」で訳が残りません。(#239、@sabopura さんの貢献)
- **別のサイトへ移る iframe があっても翻訳が止まりません。** 走査が途中で落ちず、見つけた段落は送られます。(#219、@sabopura さんの貢献)
- **言語の判定が実際の文字体系を見るようになりました。** `lang="ja"` のページにあるアクセント付きの英語段落が飛ばされません。(#236、@sabopura さんの貢献)
- **service worker が止まっても翻訳が固まりません。** 生存確認で無応答を検出し、「翻訳中」のまま永久に待たなくなります。(#232、@sabopura さんの貢献)
- **モデルが壊れた1バイトを出してもページが止まりません。** 不正な UTF-8 は置換文字になり、GPU の喪失として読み直しを繰り返しません。(#218、@sabopura さんの貢献)
- **YouTube Shorts の字幕が訳されます。** 非表示の通常プレーヤーが残っていても、Shorts のプレーヤーを優先して拾います。(#237、@sabopura さんの貢献)
- **右から左のページでもポップアップが読みやすくなりました。** ポップアップは左から右の配置になり、訳文は訳先言語の向きに従います。(#238、@sabopura さんの貢献)
- **各言語の表示が整いました。** 12言語に残っていた英語と誤訳を直し、区切り文字や長いラベルも読みやすくしました。(#246、@sabopura さんの貢献)
- **npm ライブラリ。** 5つの `@sakutto/*` ライブラリ（`core`、`models`、`runtime-wllama`、`ocr`、`pdf`）を、拡張機能と同じバージョンで npm に公開しました。ほかのアプリからも、Sakutto の翻訳・モデル・OCR・PDF レイアウトの部品を利用できます。詳しくは README の [Libraries セクション](https://github.com/jammaru/sakutto#libraries)と [npm](https://www.npmjs.com/org/sakutto) をご覧ください。拡張機能が主な製品です。(#223、#263、#272)
- 謝辞: このリリースに貢献してくださった @sabopura さん（#243、#244、#240、#242、#250、#251、#253、#248、#247、#252、#249、#222、#221、#245、#241、#231、#220、#228、#230、#229、#239、#219、#236、#232、#218、#237、#238、#246）、@kiyoka さん（#271、#233、#227、#226、#225、#224、#203）、ありがとうございました。

## [1.12.0] - 2026-12-01

### Improvements

- **Link-heavy pages translate faster.** Empty placeholder tags that carry no text are no longer sent to the model, so pages made mostly of links need fewer output tokens and finish sooner. (#204, thanks @sabopura)
- **Fewer translations are cut off and regenerated.** The output budget now leaves room for placeholder tags and digits, so long lists of links and numbers fit in one pass. (#201, thanks @sabopura)
- **Long pages no longer block the main thread while being scanned.** DOM scans skip work that does not apply, so long articles no longer produce main-thread tasks over 50 ms. (#202, thanks @sabopura)
- **Less CPU work beside WebGPU.** Translation now uses one CPU thread alongside WebGPU, which cuts CPU time sharply for typical translations. (#205, thanks @sabopura)
- **Faster model loading.** The PLaMo tokenizer tables are now built more efficiently, cutting total model load time from about 2.9 s to 2.0 s, and the tokenizer uses less memory. (#213, thanks @sabopura)
- **The model is released after the configured idle time.** Moving between tabs no longer reloads the model and restarts the idle timer, so it unloads as configured after its last use. (#215, thanks @sabopura)

### Bug Fixes

- **PDF: figure labels keep their source width when translated.** (#196, thanks @kiyoka)
- **PDF: reference columns stay separate and titles inside quotation marks are translated.** (#198, thanks @kiyoka)
- **PDF: pseudocode in papers keeps its original typography.** (#199, thanks @kiyoka)
- **PDF: boundary-condition translations no longer clip the start of a line.** (#200, thanks @kiyoka)

### Thanks

- @sabopura — faster link-heavy pages, output budget, DOM scans, CPU threads, tokenizer setup, and idle model release (#204, #201, #202, #205, #213, #215)
- @kiyoka — PDF figure labels, reference columns, pseudocode, and boundary conditions (#196, #198, #199, #200)

### 日本語

- **リンクの多いページの翻訳が速くなりました。** 中身のないプレースホルダータグをモデルに送らなくなり、リンクが多いページでも出力するトークンが減って速く終わります。(#204、@sabopura さんの貢献)
- **訳文が途中で切れて作り直されることが減りました。** 出力の予算にプレースホルダータグと数字の分を確保し、リンクや数字の多い長い文章も1回で収まります。(#201、@sabopura さんの貢献)
- **長いページの走査でメインスレッドが止まらなくなりました。** DOM の走査で不要な処理を省き、長い記事でもメインスレッドのタスクが 50 ms を超えなくなりました。(#202、@sabopura さんの貢献)
- **WebGPU と並べて使う CPU スレッドを1本にしました。** 一般的な翻訳で CPU 時間が大きく減ります。(#205、@sabopura さんの貢献)
- **モデルの読み込みが速くなりました。** PLaMo のトークナイザー表の構築を効率化し、モデル読み込み全体の時間が約2.9秒から約2.0秒に短縮されました。トークナイザーのメモリ使用量も減ります。(#213、@sabopura さんの貢献)
- **設定した待機時間が過ぎるとモデルを解放するようになりました。** タブを移動するたびにモデルを読み込み直して待機時間がリセットされることがなくなり、最後に使ってから設定どおりに解放されます。(#215、@sabopura さんの貢献)
- **PDF: 図のラベルの訳文に原文の幅を確保するようにしました。** (#196、@kiyoka さんの貢献)
- **PDF: 参考文献の段を分離し、引用符内のタイトルも翻訳するようにしました。** (#198、@kiyoka さんの貢献)
- **PDF: 論文の擬似コードを原文の組版のまま表示するようにしました。** (#199、@kiyoka さんの貢献)
- **PDF: 境界条件の訳文で行頭が欠けないようにしました。** (#200、@kiyoka さんの貢献)
- 謝辞: このリリースに貢献してくださった @sabopura さん（#204、#201、#202、#205、#213、#215）、@kiyoka さん（#196、#198、#199、#200）、ありがとうございました。

## [1.11.0] - 2026-11-29

### Features

- **Redesigned extension popup.** The popup is now a compact 340px single column built around one large main button that shows translation progress on the button itself. Keyboard shortcuts fold behind one row and expand on demand. The layout fits every supported language without scrolling, and starting translation no longer reverts on an accidental double-click. (#197, building on the layout work in #185; thanks @sabopura and @RateteDev)

### Bug Fixes

- **PDF: multi-digit chemical subscripts restored.** (#182, thanks @Seyamalam)
- **PDF: keep the prose row when an orphan script line attaches downward.** (#175, thanks @Seyamalam)
- **PDF: figure and table references are no longer misclassified as captions; overlong captions are split.** (#178, thanks @kiyoka)
- **PDF: inline-math line splits, display-math fragment overwrites, and footnote joining fixed.** (#179, thanks @kiyoka)
- **PDF: Easy Japanese pieces joined without a space.** (#108, thanks @KuljeetSinghXDA)
- **Captions: no space beside CJK punctuation when joining cues.** (#104, thanks @KuljeetSinghXDA)
- **PDF: short CJK paragraphs treated as prose without touching layout.** (#105, thanks @KuljeetSinghXDA)

### Docs

- Official site and contributor list updates only; no extension behavior change. (#173, #176, #177, #195)

### Thanks

- @sabopura — popup one-column redesign (#197)
- @RateteDev — popup layout rework (#185)
- @Seyamalam — PDF subscripts and orphan script line (#182, #175)
- @kiyoka — PDF captions and math/footnotes (#178, #179)
- @KuljeetSinghXDA — PDF Easy Japanese spacing and CJK caption/p paragraph fixes (#108, #104, #105)

### 日本語

- **拡張機能のポップアップを再設計しました。** ポップアップは幅340pxの1列にまとまり、大きなメインボタンに翻訳の進捗を表示します。キーボードショートカットは1行に折りたたんで、必要なときに展開できます。すべての対応言語でスクロールせずに収まり、誤ってダブルクリックしても翻訳が元に戻らなくなりました。(#197、#185 のレイアウト実装をもとにしています。@sabopura さんと @RateteDev さんの貢献)
- **PDF: 複数桁の化学式の下付き文字を復元しました。** (#182、@Seyamalam さんの貢献)
- **PDF: 下に続く孤立したスクリプト行がある場合でも本文の行を保持します。** (#175、@Seyamalam さんの貢献)
- **PDF: 図や表への参照をキャプションと誤判定しないようにし、長すぎるキャプションを分割します。** (#178、@kiyoka さんの貢献)
- **PDF: インライン数式の行分割、ディスプレイ数式の断片による上書き、脚注の結合を修正しました。** (#179、@kiyoka さんの貢献)
- **PDF: やさしい日本語の断片をスペースなしでつなぎます。** (#108、@KuljeetSinghXDA さんの貢献)
- **字幕: CJK の句読点の隣でつなぐときにスペースを入れません。** (#104、@KuljeetSinghXDA さんの貢献)
- **PDF: 短い CJK の段落はレイアウトを変えずに本文として扱います。** (#105、@KuljeetSinghXDA さんの貢献)
- 公式サイトとコントリビューター一覧の更新のみで、拡張機能の動作変更はありません。(#173、#176、#177、#195)

- 謝辞: このリリースに貢献してくださった @sabopura さん（#197）、@RateteDev さん（#185）、@Seyamalam さん（#182、#175）、@kiyoka さん（#178、#179）、@KuljeetSinghXDA さん（#108、#104、#105）、ありがとうございました。

## [1.10.1] - 2026-11-26

### Bug Fixes

- **Fixed whole-page translation skipping comments on arca.live.** arca.live stores each comment in a bare `<pre>` element, which Sakutto treated as a code block and left out of page translation (selection translation was not affected). Text-only `<pre>` bodies inside a board's comment area are now translated and keep their line breaks, while real code blocks stay excluded as before. (#172)
- **Better PDF layout for staggered two-column papers and text wrapped around icons.** Two columns whose lines drift out of step with each other are now detected as separate columns, so the translation no longer runs across the gutter or merges neighboring paragraphs. Justified lines with wide word spacing stay in one piece, tight-leading prose is no longer mistaken for inline math, and a paragraph that wraps around a small icon in its top-left corner is translated with the same wrapping, both in the reader and in the downloaded PDF. (#169, for #162, thanks @kiyoka)

### Thanks

- @kiyoka — staggered two-column and icon-wrap PDF layout fix (#169)

### 日本語

- **arca.live のコメントがページ翻訳で訳されない問題を修正しました。** arca.live はコメント本文を単独の `<pre>` 要素に入れており、Sakutto がコードブロックとみなしてページ翻訳の対象から外していました（選択して翻訳は影響を受けていませんでした）。掲示板のコメント欄にある文字だけの `<pre>` は翻訳対象にし、改行も保ちます。本物のコードブロックはこれまでどおり対象外です。(#172)
- **段が互い違いの二段組の論文PDFと、アイコンを回り込む文章のレイアウトを改善しました。** 行の位置が左右でずれている二段組も別々の段として検出するので、訳文が段の間をまたいだり、隣の段落とつながったりしません。単語の間隔が広い両端揃えの行は分割せず、行間の詰まった文章を数式と誤認しないようにしました。左上の小さなアイコンを回り込む段落は、同じ回り込みのまま訳文を表示し、ダウンロードするPDFにも反映します。(#169、#162 への対応。@kiyoka さんの貢献)
- 謝辞: このリリースに貢献してくださった @kiyoka さん（#169）、ありがとうございました。

## [1.10.0] - 2026-11-24

### Features

- **Scanned PDFs are now translated with on-device OCR.** The PDF reader recognizes the text of image-only pages with PP-OCRv6 (ONNX Runtime Web, WebGPU when available, otherwise WASM) and translates it, entirely in your browser. PDFs that already have a text layer are translated directly, as before, and are never held back by OCR: on pages that mix text and images, the text is translated first and decorative images such as logos are skipped. The "recognizing scanned page" message only appears on image-only pages. (#160, building on the OCR work in #154)
- **Download the translated PDF.** A new button saves the translation exactly as it looks in the reader, rendered at high resolution with an invisible text layer so the result stays searchable. The export waits until every page is translated. (#160)
- **The OCR model (about 23 MB) is set up with the translation model.** New installs get it during onboarding, which now shows PLaMo and OCR progress on separate rows. Existing users who already have PLaMo are not sent a download on update; when OCR is first needed, the reader and image translation show an inline "Download OCR model" button with progress, and recognition resumes automatically once it finishes. (#160)
- **Redesigned YouTube caption translation.** On recorded videos, including auto-generated captions, Sakutto now reads the player's timed-text track, translates ahead of playback and shows each sentence in sync with the video, removing the multi-second lag and dropped lines. Sentences are no longer cut mid-word or inside numbers such as `5.5`, short captions stay on screen for at least about 1.2 s, and the original line is shown while a translation is still on its way. Live streams get a two-line original/translation overlay that translates the rolling captions incrementally. Pure sound tags such as `[Music]` are no longer translated. (#147)

### Improvements

- **Page translations no longer make the page jump.** Instead of rewriting a paragraph token by token, which kept pushing the text below it around, page translation now shows each sentence as soon as it is translated and keeps the block's height until the paragraph is done, so the first translated text appears as quickly as before while the layout stays calm. A new "How page translations appear" setting also offers swapping in each paragraph once it is finished, in one short motion, and the previous token-by-token display. Menus and tables still fill in line by line, and with reduced motion enabled, translations fade in without movement. (#159, with thanks to sabopura)
- **Better PDF layout for two-column papers.** Left and right columns are handled separately and translations wrap inside their own column, so they no longer overlap the neighboring column. Headings from the two columns are no longer merged, words like `3D` or `2024年度` are no longer mistaken for headings, figure labels stay inside their figures with the caption placed below as its own block, formula lines are kept as they are instead of being translated, and stray OCR fragments are merged into the previous paragraph or dropped. (#160)
- **Faster-feeling PDF reading.** The page you are looking at is loaded, recognized and translated first, translations appear as they arrive, and OCR results are cached and prefetched. (#160)
- The Japanese UI now writes "PDF" in half-width characters, and the new strings are translated into all 14 locales. (#160)

### Bug Fixes

- On X (x.com), bilingual translations no longer disappear right after a page translation finishes, line breaks and blank lines in logged-in timeline posts are preserved instead of being collapsed into one paragraph, and replies are translated too. (#165, fixes #161 — thanks to ninenine0425-commits for the report)
- Local server: streaming responses framed with CRLF or CR line endings (common on aiohttp/httpx-based OpenAI-compatible servers) now arrive token by token instead of all at once when the stream ends. (#107, closes #106, with thanks to Seyamalam)
- PDFs served with both `filename` and `filename*` in `Content-Disposition` now show the UTF-8 file name, following RFC 6266. (#164, fixes #151 — thanks to Seyamalam for the report)

### Maintenance

- Development dependencies were updated and the Svelte sources reformatted for the new Prettier plugin; no runtime, manifest or permission changes. (#166, follow-up to #163)

### Thanks

- Thank you to everyone who contributed to this release.
- @sabopura — calmer page translation reveal (#159)
- @Seyamalam — local server SSE line-ending fix (#107), and the reports behind #106 and #151
- @ninenine0425-commits — the X timeline bug report (#161)

### 日本語

- **スキャンPDFを端末内OCRで翻訳できるようになりました。** PDFリーダーが画像だけのページの文字を PP-OCRv6（ONNX Runtime Web。WebGPU が使えれば WebGPU、使えなければ WASM）で読み取り、ブラウザー内だけで翻訳します。テキスト層があるPDFは従来どおりそのまま翻訳し、OCRを待たせません。テキストと画像が混在するページではテキストを先に翻訳し、ロゴなどの装飾画像はOCRしません。「スキャンしたページを文字認識しています」の表示は画像だけのページでのみ出ます。(#160、#154 のOCR実装をもとにしています)
- **翻訳後のPDFをダウンロードできるようになりました。** リーダーに表示している訳文を見た目そのまま高解像度でPDFに書き出します。見えないテキスト層を重ねているので検索もできます。書き出しはすべてのページの翻訳完了を待ってから行います。(#160)
- **OCRモデル（約23 MB）を翻訳モデルと一緒にセットアップします。** 新規インストールではオンボーディングで入り、PLaMo とOCRモデルの進捗を別々の行で表示します。すでに PLaMo を入れている方は、アップデートしただけで自動ダウンロードされることはありません。OCRが必要になったとき、リーダーと画像翻訳に「OCRモデルをダウンロード」ボタンが出て、進捗を表示し、完了すると自動で認識を再開します。(#160)
- **YouTube 字幕翻訳を刷新しました。** 録画（自動生成字幕を含む）では、プレイヤーの字幕トラックを読み込んで再生より先に翻訳し、文ごとに動画と同期して表示します。数秒の遅れや字幕の欠落がなくなりました。単語の途中や `5.5` のような数値の中で文を切らず、短い字幕も約 1.2 秒は表示し、訳が間に合わない間は原文を表示します。ライブ配信では、流れる字幕を逐次翻訳し、原文・訳文の2行で表示します。`[Music]` のような効果音タグだけの行は翻訳しません。(#147)
- **ページ翻訳で画面ががたつかなくなりました。** 訳文をトークンごとに書き込んで下の文章を押し下げ続けるのをやめ、訳された文ごとにすぐ表示し、段落が終わるまでブロックの高さを保つようにしました。最初の訳が出る速さは従来と同等のまま、レイアウトが落ち着きます。新しい設定「ページの訳文の出し方」では、段落の訳ができてから短い動きで1回だけ入れ替える方式と、従来どおりできた分から表示する方式も選べます。メニューや表は1行ずつ表示し、視差効果を減らす設定のときは動かさずフェードだけにします。(#159、sabopura さんの貢献)
- **二段組の論文PDFのレイアウトを改善しました。** 左右の段を分けて扱い、訳文を段の中で折り返すので、隣の段に重なりません。左右の見出しがつながらないようにし、`3D` や `2024年度` のような語を見出しと誤認しないようにしました。図の中のラベルは枠内に収め、キャプションは図の下に独立したブロックとして表示します。数式の行は翻訳せずそのまま残し、OCRのちぎれた断片は直前の段落につなげるか削除します。(#160)
- **PDFの体感速度を上げました。** 表示中のページを優先して読み込み・OCR・翻訳し、訳文は届いた順に表示します。OCRの結果はキャッシュし、先読みもします。(#160)
- 日本語UIの「PDF」表記を半角に統一し、追加した文言を14ロケールに翻訳しました。(#160)
- X（x.com）で、ページ翻訳の完了直後に対訳が消えて原文に戻る問題を修正しました。ログイン時のタイムラインの投稿で改行や空行が1段落につながる問題も直し、返信も翻訳されるようになりました。(#165、#161 を解決。ninenine0425-commits さん、報告ありがとうございます)
- ローカルサーバー: CRLF や CR の改行で区切られたストリーミング応答（aiohttp/httpx 系の OpenAI 互換サーバーで一般的）が、ストリーム終了時にまとめてではなく、トークンごとに届くようになりました。(#107、#106 を解決。Seyamalam さんの貢献)
- `Content-Disposition` に `filename` と `filename*` の両方があるPDFで、RFC 6266 に従い UTF-8 のファイル名を表示するようにしました。(#164、#151 を解決。Seyamalam さん、報告ありがとうございます)
- 開発用の依存パッケージを更新し、新しい Prettier プラグインに合わせて Svelte のソースを整形しました。実行時の動作・manifest・権限に変更はありません。(#166、#163 の後継)

- 謝辞: このリリースに貢献してくださった @sabopura さん（#159）、@Seyamalam さん（#107、#106・#151 の報告）、@ninenine0425-commits さん（#161 の報告）、ありがとうございました。

## [1.9.1] - 2026-11-21

- オンボーディングのモデルダウンロード進捗が通知途絶後に止まったままになる不具合を修正 (#149) (#150)
- docs: add kiyoka to contributors (#152)
- docs: use dynamic GitHub release badge in READMEs (#153)
- 16 並列のとき、空いた枠にすぐ次の依頼を入れる (#133)
- Fix all-sites content-script registration race (#155)
- Remove the Brave Shields caption notice (#156)
- 公式PLaMo GGUFの複数リビジョンを検証し、未知版は更新を案内する（#157） (#158)

## [1.9.0] - 2026-11-20

### Features

- A new opt-in setting lets you grant access to all sites with a single choice. While enabled, the selection-translate button and in-page shortcuts work as soon as a page opens, without first activating Sakutto through its icon, the right-click menu, or another shortcut. YouTube subtitle translation, the mail translation banner, always-translate for a site, custom caption sites, and the local server also work without extra per-site permission prompts. Translation remains entirely on your device, and you can turn the setting off at any time to revoke access. Install-time permissions remain minimal and unchanged; with the setting off, Sakutto behaves exactly as before. (#146)

### Improvements

- The popup now explains the all-sites option near the top the first time you open it. On later opens, the hint moves below "Translate text" to keep it out of the way. (#148)

### 日本語

- 新しいオプトイン設定で、すべてのサイトへのアクセスを一度に許可できるようになりました。有効にすると、ページを開いた時点で選択翻訳ボタンとページ内ショートカットが機能します。事前にアイコンをクリックしたり、右クリックメニューや別のショートカットで Sakutto を有効化したりする必要はありません。YouTube の字幕翻訳、メール翻訳バナー、サイトの常時翻訳、カスタム字幕サイト、ローカルサーバーも、サイトごとの追加の権限プロンプトなしで動作します。翻訳は引き続きデバイス上でのみ行われます。設定をオフにすれば、いつでもアクセスを取り消せます。インストール時の権限は従来どおり最小限で変更はなく、設定がオフの場合の動作も従来と同じです。(#146)
- ポップアップを初めて開いたときは、全サイトへのアクセスに関するヒントを上部付近に表示します。2 回目以降は「Translate text」の下に表示されます。(#148)

## [1.8.1] - 2026-11-19

### Improvements

- Long selection translations now scroll inside the popup instead of covering the window. The popup header and Close control stay visible while you read, and short translations behave exactly as before. (#145, closes #144)
- Selection prefetch is faster and lighter on large pages. Small selections that are already translated are no longer re-translated in advance, scanning of large selections is bounded so it cannot stall the page, and the background prefetch that runs before you click the icon is preserved. (#141, with thanks to 4ltena; #142)

### Bug Fixes

- On AMD Vega/GCN graphics, WebGPU translation no longer produces broken output. Sakutto now disables the untested fast decode paths on these GPUs and uses the same safe path as v1.3.0; other GPUs are unaffected. (#140)
- When the WebGPU adapter is unavailable, the status message now suggests fully restarting the browser after driver updates and checking hardware acceleration / chrome://gpu. (#138)
- Unspaced text is no longer rescanned for email addresses. (#135)

### Performance

- Checking content script readiness no longer triggers a page scan, which removes avoidable work on every page. (#136)

### Docs

- The README now shows contributor avatars for Seyamalam, TKY-27, and 4ltena. (#139, #143)

### 日本語

- 選択翻訳ポップアップ: 長文翻訳はポップアップ内でスクロール表示され、ウィンドウを覆わなくなりました。ヘッダーと閉じるボタンは常に表示され、短い翻訳は従来どおりです。(#145、#144 を解決)
- 選択プレフェッチ: 大きなページで高速・軽量化。翻訳済みの短い選択範囲を事前に再翻訳しなくなり、大きな選択範囲の走査は上限付き、アイコンクリック前のバックグラウンド事前翻訳は維持されています。(#141、#142、#141 は 4ltena 氏の貢献)
- AMD Vega/GCN では、未検証の高速デコードパスを無効化し、v1.3.0 と同じ安全なパスを使用。出力が壊れる問題を修正しました。他の GPU への影響はありません。(#140)
- WebGPU アダプターが利用できない場合、ドライバー更新後はブラウザーを完全に再起動すること、ハードウェアアクセラレーションと chrome://gpu を確認するようステータスが案内します。(#138)
- スペースなしテキストのメールアドレス再走査を廃止。(#135)
- コンテンツスクリプト準備確認時にページ走査を行わなくなりました。(#136)
- README にコントリビューター（Seyamalam、TKY-27、4ltena）のアバターを追加しました。(#139、#143)

## [1.8.0] - 2026-11-19

### Improvements

- WebGPU translation now decodes much faster, so long articles finish noticeably sooner. The bundled wllama sizes its k-quant matrix–vector workgroups to fit the row on NVIDIA, takes a greedy-sampling fast path that finds the most likely token with an on-GPU argmax instead of sorting the whole vocabulary for every token, returns a result that is already ready without decoding one extra step, and lets flash attention skip KV tiles that every query row has masked out. On the test page decoding runs about 1.5× faster, a full long-article page drops from 3.9 s to 2.5 s, and average throughput rises from 377 to 572 tok/s. Translation quality is unchanged. (#111)
- The selection translation popup now has a one-click copy button beside its close control. It copies the exact text the popup is showing, line breaks included, so you can copy the finished portion of a streamed translation without waiting for the whole decode. (#129, #132)

### Bug Fixes

- On Brave, models recorded in the shared folder now show their Use and Remove actions in Settings even while the folder permission is still in the prompt state, and the list refreshes once you grant access. Deleting a model in shared-folder mode now removes only Sakutto's browser-side record — the GGUF file stays in the shared folder, and the Settings wording says so. (#130)

### Build

- Stylesheet links in the built HTML entries are now written in one deterministic order, so two package builds from the same source produce identical output and the shipped packages are reproducible. This is a build-level fix and does not change user-facing behavior. (#134)

## [1.7.3] - 2026-11-18

- docs: expand v1.7.2 changelog entries
- fix(captions): bound YouTube empty-track player-response polling (#128)

## [1.7.2] - 2026-11-18

### Bug Fixes

- Local-server translation no longer treats a missing in-browser model as a hard fault after you delete every downloaded model, and the shared-folder grant gate no longer misfires on local-server pages. Options can remove per-site rules. (#126)
- On Brave, YouTube captions can recover when timedtext tokens arrive late or Shields blocks the first fetch: polling keeps looking for a fresh `pot=` URL, document player data is used when needed, and a short notice explains when Shields may be blocking caption data. (#127)

## [1.7.1] - 2026-11-18

### Improvements

- The Settings option for line breaks in typed text, the selection popup, and compose preview is easier to use with OCR or pasted book text. “Blank line between paragraphs” now keeps real blank lines in copied translation text, and “Wider gap” shows break marks on the source field without changing how the translation string is stored. (#125)

### Bug Fixes

- On Edge, the Settings model-storage radio now stays on the shared folder after you reopen the page, even when folder permission is still in the prompt state. (#123)
- When the browser has no shared-folder picker (for example Brave with File System Access API off), Settings and onboarding show a short explanation instead of hiding model storage; Brave users see how to enable the feature flag. When the picker is available, shared-folder storage works like Chrome. (#123)
- Folder permission guidance now matches Edge’s dialog: choose “Ask every time I access” / 「アクセスするたびに確認する」, explained as the same persistent choice as Chrome’s “Allow on every visit” / 「サイトアクセス時は常に許可」 (despite the wording, no further prompts after restart). (#123, #124)

## [1.7.0] - 2026-11-18

### Features

- On Chromium-based browsers, one downloaded model can now be shared by Chrome, Edge, and multiple browser profiles, so you no longer need a separate copy for each one. Opt in during first-run onboarding or later from Settings > Model storage. When you switch, models already stored in the browser are moved into the shared folder rather than duplicated. (#66, #115, #116, #120)

### Improvements

- On Linux Chrome, diagnostics now show a clearer hint when WebGPU is unavailable, making GPU setup problems easier to understand. (#110)
- Firefox onboarding now provides clearer guidance for choosing a model storage folder. (#117)
- Success and error notices when switching model storage are now easier to see in Settings. (#122)

### Bug Fixes

- Downloading no longer stalls when you switch to shared model storage. (#117)
- After a browser restart, your keyboard shortcut can still open the permission tab for the shared folder. If no shortcut is set, Sakutto now shows a clear notice instead of a change link, and the unreliable in-page shortcut fallback has been removed. (#114, #118, #119)
- On Radeon and integrated GPUs, automatic mode no longer drops to the CPU immediately. Sakutto now retries WebGPU after a quiet GPU probe and uses clearer labels when it does fall back to the CPU. (#121)

## [1.6.3] - 2026-11-17

### Features

- Settings now has a Line breaks in the translation option for the typed-text page, the selection popup, and the compose preview. Do not add breaks is the default and produces the same joined output as before. Break between paragraphs keeps a line break at each paragraph boundary, Blank line between paragraphs adds an empty line, and Wider gap between paragraphs uses wider spacing. Breaks that OCR or pasted text left in the middle of a sentence move to the end of that sentence instead of cutting it. Page and PDF translation are unchanged. (#102)

### Bug Fixes

- Gmail and other mail bodies that use `<br>` line breaks instead of `<p>` paragraphs now keep their line and paragraph layout after translation. The translation is fitted back onto the message's existing lines, so blank lines, label lines, greetings, and signatures stay in place instead of collapsing into one block. The body is translated as one segment, and scanning the page does not split or change the message markup. (#103)

### Maintenance

- Updated three minor npm development dependencies in the npm-minor group (#99).
- Updated the TypeScript development dependency from 5.9.3 to 6.0.3 (#46).
- These updates are developer-only and do not change user-facing behavior.

## [1.6.2] - 2026-11-16

### Bug Fixes

- Gmail and Outlook message translate banners no longer appear twice or flicker after you reload the extension, restart the browser, or open several Gmail tabs at once (#101).
- In list or table cells with extra wrapping markup (for example `li > div > p`), inline identifiers such as version numbers are no longer sent to the model and rewritten (#94, thanks @Seyamalam).

## [1.6.1] - 2026-11-16

### Bug Fixes

- Gmail and Outlook message banners no longer ask for install-time host access (#98). The first time you use them, open the Sakutto popup on Gmail or Outlook and allow access once, the same way YouTube subtitles work; after that the banner appears automatically. The banner scripts run only on the mail sites you allow and are removed if you revoke access. Install-time permissions are back to the same set as 1.5.1.

## [1.6.0] - 2026-11-16

### Permissions

- The extension now asks at install for access to Gmail (mail.google.com) and Outlook on the web (outlook.live.com, outlook.office.com, outlook.office365.com, outlook.cloud.microsoft) so the mail translate banner can appear without opening the popup. Existing users may be asked to approve this on update. No other sites are added.

### Features

- Gmail messages get a Sakutto banner above the body when the message is written in a language other than the target (#88). It identifies the source language, translates only that message after a click, toggles back with Show original, and can be closed per message. Each expanded message in a thread has its own banner, and the setting can turn the feature off. The model loads only when Translate is clicked.
- After translating a Gmail message, the bar shows a Gmail-style "Translated" state with Show original / Show translation using the cached translation (#92). A gear menu offers Translate <language>, Always translate <language>, and Never translate <language> (mutually exclusive auto/never lists). The options page has a section to review and clear those lists.
- Outlook on the web gets the same per-message translate banner as Gmail (#96). It works on outlook.live.com, outlook.office.com, outlook.office365.com, and outlook.cloud.microsoft. The banner appears automatically when a message is in a language other than the target, and nothing is translated until Translate is clicked. It shares the Gmail auto/never language lists and the existing message-banner setting.
- While a Gmail or Outlook message is being translated, the banner shows progress as a percentage and replaces paragraphs as soon as each one is translated (#96).

### Bug Fixes

- On pages declared Japanese (e.g. Steam discussions in the Japanese UI), English posts that contain a Japanese quote label are now translated (#91). Language is detected on each block's own text, and kanji-only labels on Japanese pages are no longer sent for translation, so Japanese pages send far fewer blocks.
- Superscripts and subscripts are no longer lost in translations (#95). In the PDF reader, raised/lowered characters such as CH₄, 10³, m³, x², H₂O and reference markers stay in the translation as superscript/subscript instead of disappearing or turning into a wrong number like 103; on web pages `<sub>`/`<sup>` content is kept.
- Subscripts and superscripts that publishers mark up with styled spans (such as NLM sub/sup classes or vertical-align) are kept in full-page web translations, and an empty or dropped slot falls back to the original text (#97).

## [1.5.1] - 2026-11-14

### Bug Fixes

- WebGPU startup no longer hangs forever on some GPUs and drivers (for example Linux Wayland with NVIDIA). If the GPU does not respond in time, Sakutto falls back to the CPU automatically and says so. The popup no longer keeps showing "waiting for the model" after you switch between CPU and WebGPU when translation is already working. (#85)

## [1.5.0] - 2026-11-13

### Features

- When a PDF is open in the browser, the popup and right-click menu offer Translate this PDF. Sakutto fetches the file the tab is showing, opens it in its own reader tab, and translates each page in order starting from the first, including multi-column body text, figure captions, tables, lists, and rotated pages, with layout-aware placement so translations stay in the boxes their source text occupied. (#75)
- Settings has a slider for in-page translation popup text size (80–200%, default 100%) for hover tips, the selection popup, status toasts, and the typed-text preview; open tabs pick it up live. The selection popup can be widened or narrowed by dragging the left or right edge (minimum width 14em), double-clicking either edge returns automatic width, and arrow keys nudge the width when a handle is focused. (#81)
- Add Easy Japanese (やさしい日本語, `ja-easy`) as a PLaMo-only target language, so a page already in Japanese can still be translated into simpler Japanese. Chrome's built-in translator is not used for this target. (#79)

### Improvements

- Model download now verifies the pinned SHA-256 digest while bytes are still streaming in, using a background worker, so finishing setup after a large download is much faster and the progress bar shows verifying separately from downloading. (#78)

## [1.4.1] - 2026-11-13

### Bug Fixes

- Hidden characters in page text no longer break translation or fill the page with junk. Regional flag emoji now get enough space. If a translation is cut off because it ran out of room, Sakutto keeps the original text instead of showing a half-finished sentence. (#74)
- On Firefox, choosing Local server in Settings now switches the engine. If the browser does not grant access to that address, a message appears and Built-in stays selected. (#76)

## [1.4.0] - 2026-11-12

### Features

- Translate captions on YouTube (including live) and X while the video plays, on your device. A translated overlay sits on the player. Hover the player to show a Hide original caption button. Settings has a caption size slider, and you can press and hold a translated caption to drag it; YouTube and X remember their own spots, and Reset position puts them back. Auto-generated Japanese captions are translated to English. The setting is off until you turn it on in Settings or the popup. You can add other caption sites in Settings. (#69)

### Bug Fixes

- Translated captions no longer stay on screen through silence. After about 4 seconds of real silence the translation clears and the original captions come back. Short gaps still bridge. (#71)
- On a Mac, the default shortcuts are now Option+A, Option+B, Option+S, and Option+T. After an update, a command Chrome never assigned uses that default on web pages, without opening Chrome's shortcut page. A key you cleared in Chrome's editor stays off. You can still change shortcuts at chrome://extensions/shortcuts. A Chrome-assigned shortcut still translates the page even from a text field. If the default was never assigned, the keydown still reaches the field, including a textarea, and Sakutto leaves it unprevented so Option+letter can type. The in-page default does not run on chrome:// pages or in the PDF viewer. (#72)

## [1.3.0] - 2026-11-11

### Features

- Experimental: from Settings, you can send translation to a local OpenAI-compatible server on this computer, such as an MLX server on a Mac or LM Studio. Only PLaMo models are supported. The built-in engine stays the default. Accuracy is not guaranteed. (#60)

### Bug Fixes

- On some GPUs, if GPU translation output becomes garbled, Sakutto now detects it and redoes that part on the CPU instead of showing broken text. (#63)
- Switching models now drops the previous one, so translation uses the model you just chose. (#64)
- The model you selected is now saved, so the choice is still there after a restart. (#62)

## [1.2.1] - 2026-11-10

### Improvements

- After this update, per-site language overrides are reset once, and the global target language becomes the default on every site. You can set a language for one site again from the options site list. Changing the language in the popup now changes the global setting. (#58)

### Bug Fixes

- The target language no longer resets to English on each site when you had chosen another language globally, such as Japanese. (#58)
- The model you selected, such as High accuracy, is remembered after a restart. If Standard had been deleted, the selection was forgotten and translation often did not start. (#58)

## [1.2.0] - 2026-11-10

### Features

- Translate the text you are typing, on the device. Focus a message box and press Alt+T (Option+T on a Mac), click the あA button next to the field, or use the right-click menu. A live preview bar appears above the field; keep typing and it updates. Press the same shortcut again, or Ctrl+Enter (⌘+Enter on a Mac), to replace the draft; Restore original puts the previous text back. You can drag the bar, park it below the field, or move it to the bottom-right of the window. The preview has a language picker, and settings can skip the preview so one shortcut press translates and replaces. Japanese drafts go to English (or to your saved page-translation target if that is not Japanese); other drafts use that target until you pick another language. Password fields, card numbers, and sites set to never translate are left alone. You can hide the あA button. (#42)

### Improvements

- The repository now has a Firefox build target for desktop Firefox 153 and later. It is not listed on Firefox Add-ons in this GitHub release. (#50, #54, #55)

### Bug Fixes

- Page translation no longer stops partway after a download or a cancelled "leave this site?" prompt. When the tab is hidden, work already in progress is kept instead of being thrown away and redone. (#31)
- On AMD and Intel GPUs, WebGPU failures now fall back to CPU more reliably, and a correctness check disables a bad GPU setup instead of producing garbage text. This does not mean AMD Radeon WebGPU now works. (#49)
- A shortcut you clear on Chrome's shortcut page now stays off. Fresh installs still get Alt+A, Alt+B, Alt+S, and Alt+T. If you had already left a shortcut unassigned in Chrome before this update, the in-page default may still work until Chrome assigns a key or you turn that command off in Sakutto. (#52)

### Contributors

- Thanks to @sabopura for fixing translation that stopped partway, and for stopping wasted recomputation when the tab is hidden. (#31)

## [1.1.0] - 2026-11-09

### Features

- Faster GPU page translation — on a long, text-heavy web page translated with the GPU (WebGPU), the whole page finished about 3.7 times faster (14.6 seconds → 4.0 seconds), and the first translated paragraph appeared about 1.6 times sooner (0.5 seconds → 0.3 seconds). These numbers are from the project's long-article benchmark. They do not describe CPU translation. Times vary by page and by computer. (#27)
- The extension's screens are now available in 14 languages: English, Japanese, Korean, Simplified Chinese, Traditional Chinese, Spanish, Brazilian Portuguese, French, German, Italian, Russian, Vietnamese, Thai, and Indonesian. Anyone can contribute translations. (#30)
- Keyboard shortcuts can now be changed from Sakutto's own screens. (#32)

### Contributors

- Thanks to @sabopura for making GPU page translation faster. (#27)

## [1.0.2] - 2026-11-08

### Features

- Faster GPU page translation — the first translated paragraph appears sooner, and long pages finish faster. On the project's long-article WebGPU benchmark, the first paragraph appeared in about 0.5 seconds instead of 1.1, and the full page finished in about 14.6 seconds instead of 21.6. CPU translation is unchanged. (#25)

### Improvements

- The GitHub repository now has a Sponsor button and a Support section. Sakutto stays free and open source, with no ads or paid features. (#24)

## [1.0.1] - 2026-11-08

### Features

- Larger glossaries — each stored list (global or per site) now keeps up to 5,000 terms, up from 1,000. A translate run can carry the merged lists up to 10,000. Only terms that appear in the current text go into the model prompt. A user asked for a much larger glossary, and that seemed reasonable. (#23)
- Longer typed-text translation — paste up to 100,000 characters at once, up from 20,000. Long text is still split for the model. Surrounding page context stays at 20,000 characters. (#23)
- Faster GPU page translation — two paragraphs decode at once, each with its own cache, so long pages no longer slow down after paired paragraphs. The translated text is unchanged. CPU translation is untouched. (#22)

### Improvements

- Keyboard hints show Mac keys next to the Windows ones — Option+A, Option+B, and Option+S beside Alt+A/B/S, and ⌘+Enter beside Ctrl+Enter.
- Chrome Web Store listing matches the packaged locales — the name is "Sakutto - Local AI translation" (Japanese: "Sakutto - ローカルAI翻訳"). The short summary no longer repeats "Built with PLaMo"; that credit stays in the detailed description. (#17, #18)
- Clearer privacy policy for readers, in English and Japanese — translation runs on your device, there is no account, advertising, or analytics, and the only file the extension downloads is the model. (#21)

### Bug Fixes

- Text typed into a search box, message box, or form is no longer treated as page copy, including inputs wrapped in custom elements. Closed shadow roots stay out of reach. (#19, #20)
- A run of dots or asterisks in ordinary page text is no longer treated as a hidden password — only a real password field is masked that way. (#20)
- The on-page translation overlay is isolated from the host page, so a site script cannot read it, rewrite it, or turn on "always translate this site" for you.
- Model download remains the only network use — no page text, no credentials — and extension pages do not load remote scripts, styles, or fonts. The model file is kept only when its hash matches the pin. These surfaces are checked in tests. (#20)

## [1.0.0] - 2026-11-06

- No commits since the previous release.

## [0.1.1] - 2026-11-06

- Initial public source release
- Rename the public product to Sakutto.
- Format the store zip example after the package rename.
- Redraw the Sakutto mark as a folded strip.
- Ignore local video renders.
- Restore onboarding after the pinned GGUF commits moved.
- Add Chrome Web Store listing copy and review notes (#3)
- Show a selection icon that translates the highlight immediately (#5)
- Add a manual Chrome Web Store upload workflow. (#4)
- Keep long pages moving while PLaMo translates
- Keep translated text readable and translate whole pages
- Translate pages with PLaMo only, with no 簡易訳 badge or Chrome draft (#8)
- Add a durable page-translation speed bench with headline numbers (#9)
- Fix ranking-table layout collapse and pack short blocks into one request (#10)
- Make whole-page PLaMo translation continuous: one prompt per paragraph, headline first, held tok/s, WebGPU fallback detection (#11)
- Describe PLaMo license terms in onboarding and record consent honestly (#12)
- Serve bundled licences as UTF-8, cover special page prose, add typed translation, clarify licence onboarding (#13)
- Hide start controls until PLaMo can answer, and compare typed text side by side (#14)
- Drop the typed page's outer card and separate the panes with rules
- Keep the local launch-video renders out of git and the linter
