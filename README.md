<div align="center">
  <img src="public/icon/128.png" width="88" alt="Sakutto icon">
  <h1>Sakutto</h1>
  <p><strong>Translate pages, PDFs, videos, and the text you type — locally, with PLaMo.</strong></p>
  <p>
    <a href="https://chrome.google.com/webstore/detail/mhlbjjijfkoghmcjndgdimhdlfkhadfl"><img src="https://img.shields.io/chrome-web-store/v/mhlbjjijfkoghmcjndgdimhdlfkhadfl?logo=googlechrome&logoColor=white&label=Chrome%20Web%20Store" alt="Chrome Web Store"></a>
    <a href="https://chrome.google.com/webstore/detail/mhlbjjijfkoghmcjndgdimhdlfkhadfl"><img src="https://img.shields.io/chrome-web-store/users/mhlbjjijfkoghmcjndgdimhdlfkhadfl" alt="Chrome Web Store users"></a>
    <a href="https://chrome.google.com/webstore/detail/mhlbjjijfkoghmcjndgdimhdlfkhadfl"><img src="https://img.shields.io/chrome-web-store/rating/mhlbjjijfkoghmcjndgdimhdlfkhadfl" alt="Chrome Web Store rating"></a>
    <a href="https://addons.mozilla.org/firefox/addon/sakutto-local-ai-translation/"><img src="https://img.shields.io/amo/v/sakutto-local-ai-translation?logo=firefoxbrowser&logoColor=white&label=Firefox%20Add-ons" alt="Firefox Add-ons"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="License: MIT"></a>
    <a href="https://github.com/jammaru/sakutto/releases/latest"><img src="https://img.shields.io/github/v/release/jammaru/sakutto?label=release" alt="Latest release"></a>
    <a href="https://discord.gg/pdSRBaSr38"><img src="https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white" alt="Discord"></a>
    <a href="https://github.com/jammaru/sakutto/stargazers"><img src="https://img.shields.io/github/stars/jammaru/sakutto?style=flat&logo=github" alt="GitHub stars"></a>
  </p>
  <img src="docs/images/readme/en/hero-page-translation.jpg" width="900" alt="Sakutto translating a page in place, with the popup open">
</div>

> **Unofficial port / 非官方移植:** This repository is an unofficial port of [Sakutto](https://github.com/jammaru/sakutto) by jammaru for **Microsoft Edge (desktop and Android)**. It is not affiliated with or endorsed by jammaru, and not affiliated with Preferred Networks, Inc. Please report problems with this port at [JackalZheng/sakutto-android-edge/issues](https://github.com/JackalZheng/sakutto-android-edge/issues), not upstream. Upstream: <https://github.com/jammaru/sakutto>. Port details and build instructions: [docs/EDGE_ANDROID.md](docs/EDGE_ANDROID.md). Edge Add-ons listing: [docs/EDGE_ADDONS_LISTING.md](docs/EDGE_ADDONS_LISTING.md). Privacy policy for this port: [site/privacy/index.html](site/privacy/index.html) (published at <https://jackalzheng.github.io/sakutto-android-edge/privacy/>).
>
> 本 repo 是 jammaru 的 [Sakutto](https://github.com/jammaru/sakutto) 移植到 **Microsoft Edge（桌面版與 Android）** 的非官方版本，與原作者 jammaru 及 Preferred Networks, Inc. 無關。以下功能說明是上游 README（PDF、OCR、字幕、郵件、七頁設定、函式庫都保留）。

Sakutto is an unofficial Chrome and Firefox extension that translates web pages, PDFs (including scans), images, video captions, selections, and the text you type — on your device. The default engine is [PLaMo 3 Translate](https://huggingface.co/pfnet/plamo-3-translate-0.8b-GGUF), running through a pinned [wllama](https://github.com/ngxson/wllama) build on WebGPU or CPU.

For PLaMo's 53 languages, every translated line comes from PLaMo. On Chrome, Chrome's built-in translator is used only for the 11 extra targets PLaMo cannot produce. Firefox uses PLaMo only. There is no account, no advertising, and no telemetry. Built with PLaMo. Not affiliated with Preferred Networks, Inc.

## Contents

- [Why Sakutto](#why-sakutto)
- [Features](#features)
- [Install](#install)
- [Microsoft Edge, desktop and Android](#microsoft-edge-desktop-and-android)
- [Shortcuts](#shortcuts)
- [FAQ](#faq)
- [Privacy](#privacy)
- [Permissions](#permissions)
- [Development](#development)
- [Libraries](#libraries)
- [Contributing](#contributing)
- [Support](#support)
- [Contributors](#contributors)
- [Sponsors](#sponsors)
- [Licenses](#licenses)

## Why Sakutto

- **Local-first by default.** Page text, selections, your glossary, and translations stay on your device. There is no analytics or crash reporting.
- **Everything you read and write.** Translate a whole page, a selection, a PDF, video captions, a message box, or the dedicated text page — without switching tools.
- **Layout-aware PDFs.** Columns, tables, captions, and rotated pages keep their structure. Translated text is fitted into the space the source occupied.
- **Free and open source.** MIT-licensed code, no ads, no paid features, and Chrome and Firefox builds.

## Features

<table>
  <tr>
    <td width="54%" valign="top">
      <h3>Whole-page translation and selections</h3>
      <p>Translate a page in place or switch to a bilingual view. Select text for an on-device popup translation, with adjustable text size and a selection panel you can resize by dragging either edge.</p>
      <p>Set a target language per site, turn automatic translation on where you want it, and keep the page in its original language until PLaMo is ready — no draft from another engine.</p>
    </td>
    <td width="46%" valign="top">
      <img src="docs/images/readme/en/hero-page-translation.jpg" width="100%" alt="Sakutto popup on a translated page, with target language and reading style controls">
    </td>
  </tr>
  <tr>
    <td width="54%" valign="top">
      <h3>Type anywhere — or on a dedicated page</h3>
      <p>Focus a message box, textarea, or other editable field and press Alt+T (Option+T on a Mac). A live preview appears above the field; press again or Ctrl+Enter (⌘+Enter) to replace the draft. Restore original puts it back.</p>
      <p>The あA button next to the field does the same, and a dedicated typed-text page handles up to 100,000 characters with a Copy button. Password fields and sites marked never translate are left alone.</p>
    </td>
    <td width="46%" valign="top">
      <img src="docs/images/readme/en/typed-text.jpg" width="100%" alt="Sakutto typed-text page with source and translation side by side">
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <h3>Gmail and Outlook message banner</h3>
      <p>On <code>mail.google.com</code> and Outlook on the web (<code>outlook.live.com</code>, <code>outlook.office.com</code>, <code>outlook.office365.com</code>, and <code>outlook.cloud.microsoft</code>), a banner above each expanded message offers to translate that body only when the language differs from your target. The mail site is requested once when you enable the banner from the popup or Settings, like video captions. Nothing runs until you click; × after translation restores the original and hides the banner for that message.</p>
    </td>
  </tr>
  <tr>
    <td width="54%" valign="top">
      <h3>PDF reader translation</h3>
      <p>Browsers draw PDFs in their own viewer, which extensions cannot read. Sakutto reads the file itself, opens it in its own reader, and translates page by page — English papers into Japanese, Japanese documents into English, or any other supported direction.</p>
      <p>The layout is preserved: two-column text stays in two columns, table numbers stay under their headings, and captions stay with their figures. Blocks already in the target language are left as drawn. Pages without a usable text layer are recognized with on-device PP-OCRv6; normal text pages never run OCR.</p>
    </td>
    <td width="46%" valign="top">
      <img src="docs/images/readme/en/pdf-layout.jpg" width="100%" alt="The same two-column PDF page in English and in its Japanese translation">
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <h3>Scanned PDF and image OCR</h3>
      <p>PP-OCRv6 recognizes horizontal and vertical Japanese and English on your device. Right-click an image and choose <strong>Translate image with Sakutto</strong> to see its translation and recognized source text in a panel. Cross-origin images use canvas/CORS when possible, with a visible-tab capture fallback granted by that click — no new image-host permission. Settings offers a fast standard OCR bundle (22.9 MB) and a larger high-accuracy bundle (138.6 MB), with resumable downloads and per-tier deletion.</p>
    </td>
  </tr>
  <tr>
    <td width="54%" valign="top">
      <h3>Video caption translation</h3>
      <p>Translate captions on YouTube (including live) and X while the video plays, with a translated overlay on the player. HTML5 caption tracks and custom caption sites are supported too.</p>
      <p>Caption translation is off until you enable it. A size slider, draggable positions for YouTube and X, a reset button, and a hide-original control keep the overlay out of your way.</p>
    </td>
    <td width="46%" valign="top">
      <img src="docs/images/readme/en/video-captions.jpg" width="100%" alt="Translated captions over a video player">
    </td>
  </tr>
  <tr>
    <td width="54%" valign="top">
      <h3>Your glossary</h3>
      <p>Keep a global glossary and per-site glossaries so names, product terms, and technical vocabulary come back the way you write them. Each stored list holds up to 5,000 terms, and a translate run can merge up to 10,000.</p>
      <p>Only terms that appear in the current text go into the prompt. Import and export CSV from Settings.</p>
    </td>
    <td width="46%" valign="top">
      <img src="docs/images/readme/en/glossary.jpg" width="100%" alt="Glossary settings with per-site scope and CSV import/export">
    </td>
  </tr>
  <tr>
    <td width="54%" valign="top">
      <h3>Easy Japanese (やさしい日本語)</h3>
      <p>Choose Easy Japanese as a target to turn ordinary Japanese into simpler Japanese — useful for accessibility, public information, and language learners. A Japanese page can be translated into simpler Japanese without leaving the language.</p>
      <p>This target is produced by PLaMo only. Chrome's built-in translator cannot make it, so it is never handed off to Chrome.</p>
    </td>
    <td width="46%" valign="top">
      <img src="docs/images/readme/en/easy-japanese.jpg" width="100%" alt="Settings showing Easy Japanese selected as the target language">
    </td>
  </tr>
  <tr>
    <td width="54%" valign="top">
      <h3>Local OpenAI-compatible server (experimental)</h3>
      <p>Settings can point PLaMo requests at an OpenAI-compatible server on this computer, such as <code>mlx_lm.server</code>, LM Studio, Ollama, or a <code>llama-server</code>-class tool. Only PLaMo models are supported.</p>
      <p>Sakutto sends its PFML3 prompt to raw <code>/v1/completions</code>, or raw <code>/api/generate</code> for Ollama; chat completions are not used. Ollama also requires browser extension origins in <code>OLLAMA_ORIGINS</code>. Accuracy is not guaranteed and output can differ from the built-in engine, including mistranslations. The built-in engine stays the default.</p>
    </td>
    <td width="46%" valign="top">
      <img src="docs/images/readme/en/local-server.jpg" width="100%" alt="Experimental local server settings with mlx_lm.server, LM Studio, and Ollama presets">
    </td>
  </tr>
</table>

## Install

Sakutto is published on both stores:

- **Chrome Web Store** — [Sakutto - Local AI translation](https://chrome.google.com/webstore/detail/mhlbjjijfkoghmcjndgdimhdlfkhadfl) (Chrome 116 or later).
- **Firefox Add-ons** — [Sakutto - Local AI translation](https://addons.mozilla.org/firefox/addon/sakutto-local-ai-translation/) (Firefox 153 or later).

**Up and running in three steps:**

1. Install from your browser's store, then pin Sakutto to the toolbar.
2. Open the popup and choose **Translate this page** — or press Alt+A (Option+A on a Mac).
3. Accept the PLaMo licence and let the one-time model download finish. After that, translation runs on your device and works offline.

No account is needed. The model weights are not in this repository or in the store package.

## Microsoft Edge, desktop and Android

Edge for Android: see [docs/EDGE_ANDROID.md](docs/EDGE_ANDROID.md). Build the Edge package with `pnpm build:edge` (output `.output/edge-mv3`) and `pnpm zip:edge` for the Edge Add-ons zip. Stable Edge for Android does not sideload an unpacked extension and does not open the full Chrome Web Store. The release path is Microsoft Edge Add-ons, tested on a phone in Edge Canary with **Android Extensions Search**. Desktop Edge can load the same Edge package. Edge has no Chrome Translator API, so translation uses PLaMo only, as on Firefox. Every model is offered; the ones over 1 GB run on the CPU on a phone. There are no keyboard shortcuts on a phone: a floating action button (tap to translate or restore, long-press for the selection or the writing translator), a bilingual toggle on the progress bar, and 44px touch targets. The settings page shows a Gestures section instead of keyboard shortcuts on Android. Listing copy: [docs/EDGE_ADDONS_LISTING.md](docs/EDGE_ADDONS_LISTING.md).

**v1.3.0 (port):** Settings → Model lists six models by size (Qwen3 0.6B, PLaMo 3 0.8B default, Gemma 3 1B, Qwen3 1.7B, Hy-MT2 1.8B, PLaMo 3 2B); Qwen3/Gemma are marked GPU experimental and run on the CPU under Automatic on Adreno. Settings → Compute backend offers Automatic (recommended), GPU (WebGPU) and CPU, and shows the detected GPU. On Qualcomm Adreno, Automatic now uses WebGPU with the round-6 kernels (about 2.25 s per paragraph vs 2.9 s on the CPU on a POCO F5 Pro); the Adreno GPU profile offers six setups (Optimized r6-r4, q4_K only, round 6 with 2 rows, Low memory, Compatible r5, Round 4), each with a recommendation. If the GPU garbles text, Sakutto moves to the CPU by itself. See [CHANGELOG.md](CHANGELOG.md).

> **v1.3.0（移植版）：** 設定 →「模型」依檔案大小列出 6 個模型（Qwen3 0.6B、PLaMo 3 0.8B（預設）、Gemma 3 1B、Qwen3 1.7B、Hy-MT2 1.8B、PLaMo 3 2B）；Qwen3／Gemma 標示「GPU 實驗性」，在 Adreno 上「自動」會用 CPU。設定 →「運算後端」可選「自動（建議）」、「GPU (WebGPU)」、「CPU」，並顯示偵測到的 GPU。在 Qualcomm Adreno 上，「自動」現在會使用第 6 輪核心的 WebGPU（POCO F5 Pro 上每段約 2.25 秒，CPU 約 2.9 秒）；「Adreno GPU 設定檔」提供 6 種設定（最佳化 r6-r4、純 q4_K 新算法、第 6 輪每組 2 列、低記憶體、相容 r5、第 4 輪相容），各附建議說明。GPU 若產生亂碼，Sakutto 會自動改用 CPU。

## Shortcuts

| Action                                          | Windows / Linux              | Mac                                 |
| ----------------------------------------------- | ---------------------------- | ----------------------------------- |
| Translate the page, or restore the original     | Alt+A (Firefox: Alt+Shift+A) | Option (⌥)+A (Firefox: Alt+Shift+A) |
| Switch between replaced text and bilingual text | Alt+B (Firefox: Alt+Shift+B) | Option (⌥)+B (Firefox: Alt+Shift+B) |
| Translate the selection                         | Alt+S (Firefox: Alt+Shift+S) | Option (⌥)+S (Firefox: Alt+Shift+S) |
| Translate the text you are writing              | Alt+T (Firefox: Alt+Shift+T) | Option (⌥)+T (Firefox: Alt+Shift+T) |
| Open the PDF the tab shows in the reader        | Not set — bind one           | Not set                             |
| Translate typed text (on the typed-text page)   | Ctrl+Enter                   | ⌘+Enter                             |

The same actions are in the toolbar popup and the right-click menu. Chrome owns extension shortcuts, so change them in Chrome's editor: the settings page has a **Keyboard shortcuts** panel, and the popup has a **Change shortcuts** link. Firefox uses Alt+Shift+letter by default and opens Firefox's own editor.

Chrome delivers assigned commands even while a text field is focused. If a command is Not set, the popup and options show a notice with a button to `chrome://extensions/shortcuts`; assign it there. Sakutto does not listen for page keydown events as a fallback, because its runtime content scripts are injected only after you invoke the extension. No additional host permission is requested. Alt+D is not a default because Chrome uses it for the address bar.

## FAQ

**Do I need a GPU?**

No. WebGPU is recommended for speed, and Sakutto uses it when the browser and GPU support it. If the GPU does not respond or produces garbled output, Sakutto falls back to CPU and says so. CPU translation works everywhere but is slower; Firefox extension pages are not cross-origin isolated, so Firefox CPU is single-threaded.

**How big is the model download?**

The default 0.8B Q4_K_M model is about **546 MB**. The standard OCR detector/recognizer bundle is **22.9 MB**, and the high tier is **138.6 MB**. They are downloaded from Hugging Face, verified with pinned SHA-256 digests, and kept in the extension's on-device storage. Downloads can resume after an interruption, and you can delete models and the translation cache from Settings. ONNX Runtime Web and the OCR dictionary are packaged locally.

**Does my text leave my device?**

No, not by default. Translation runs on your device, and the developer receives no page text, selections, glossary, or translations. The extension's own network requests are the model download, a PDF fetch from the site the tab already shows, and — only if you turn it on — requests to the local server address you set. A URL outside this computer requires an explicit warning confirmation. See [PRIVACY.md](PRIVACY.md).

**Which languages are supported?**

PLaMo 3 Translate supports **53 languages in either direction**, and the source language is detected from the page. The default target follows your browser UI language, falling back to English. **Easy Japanese (`ja-easy`)** is an additional PLaMo-only target.

On Chrome, 11 further targets (cs, da, el, fi, kn, no, pt, ro, sv, tr, uk) are translated only by Chrome's built-in translator. Firefox hides those targets. The interface itself is available in 14 languages: English, Japanese, Korean, Chinese (Simplified and Traditional), Spanish, Portuguese (Brazil), French, German, Italian, Russian, Vietnamese, Thai, and Indonesian.

**Why does a page stay in the original language for a while?**

PLaMo is the only engine used for its languages, so a page waiting for the model keeps its source text instead of showing a draft from Chrome's translator. Chrome's built-in translator is used only for the 11 extra targets above, not as a faster stand-in while PLaMo loads.

**Can I use a local OpenAI-compatible server?**

Yes, as an experimental option. It works with PLaMo models on servers such as `mlx_lm.server`, LM Studio, Ollama, or a `llama-server`-class process. Sakutto uses the PFML3 prompt with raw `/v1/completions`, or Ollama's raw `/api/generate` when Ollama is detected. Ollama must allow browser extension origins in `OLLAMA_ORIGINS`; otherwise it rejects `/api/generate` with 403. On Linux, run `sudo systemctl edit ollama`, add `[Service]` and `Environment="OLLAMA_ORIGINS=chrome-extension://mhlbjjijfkoghmcjndgdimhdlfkhadfl"` for the Chrome Web Store build (use the exact origin Sakutto shows for Firefox or unpacked builds), then run `sudo systemctl daemon-reload && sudo systemctl restart ollama`. macOS and Windows use the same variable with their service/app restart flow; see the [Ollama FAQ](https://docs.ollama.com/faq).

To load the pinned GGUF into Ollama, put this in a file named `Modelfile` next to the GGUF:

```dockerfile
FROM ./plamo-3-translate-0.8b-Q4_K_M.gguf
```

Run `ollama create plamo-translate -f Modelfile`, then enter `plamo-translate` as the model name in Settings. To change the context window, add `PARAMETER num_ctx <size>` to the Modelfile or set `OLLAMA_CONTEXT_LENGTH` before starting Ollama. Sakutto does not send `num_ctx` itself; the default 4096 covers the 2048-token planner budget.

Accuracy is not guaranteed, and translations can differ from the built-in engine. Design notes and model pins: [docs/design/mlx-backend.md](docs/design/mlx-backend.md). Mac timings: [bench/README.md](bench/README.md).

**What happens with PDFs?**

Open a PDF and choose **Translate this PDF** from the popup or right-click menu. Sakutto fetches the file the tab is showing, opens it in its own reader, and translates it there. The temporary copy stays inside the extension and is deleted when the reader tab closes; a leftover from a crash is removed within a day. Scanned pages without a usable text layer are recognized with on-device OCR and translated.

**Does it work in Firefox?**

Yes, on Firefox 153 or later. The Firefox build uses PLaMo only, with page, selection, and typed-text translation, plus the glossary and Easy Japanese. Firefox uses Alt+Shift+letter shortcuts by default. See [docs/FIREFOX.md](docs/FIREFOX.md) for the manual checklist and known platform limits.

## Privacy

Translation runs on your device by default. Sakutto does not send page text, selections, your glossary, or translations to the developer. There is no account, no advertising, no analytics, and no telemetry. The built-in engine's own network request is the model download from Hugging Face. On Chrome and Edge, first-run preselects a shared model folder; browser storage remains one click away. Firefox stores the model in browser storage, and can copy official models from a shared folder once; copied files are checked by size and SHA-256. Choosing a shared folder on Chromium moves verified models into it, and switching back to browser storage copies them into the browser without deleting the folder files. Grant access from the Settings tab. In Edge, choose “Ask every time I access”; in Chrome, choose “Allow on every visit” (Japanese Chrome: 「サイトアクセス時は常に許可」; Japanese Edge: 「アクセスするたびに確認する」; equivalent to Chrome’s “Allow on every visit”; despite the name, no later prompts). A one-click re-grant may sometimes be needed. That folder stays on this computer. Existing users who already use a folder keep it.

The built-in engine's own network traffic is limited to:

- the PLaMo and PP-OCRv6 model downloads from Hugging Face;
- the PDF file, fetched from the site the tab is already showing, with that tab's cookies;
- requests to an experimental local server, only when you enable it and only to the address you set.

The model file is not bundled. You can remove it and clear the translation cache in Settings. Read the full policy at [PRIVACY.md](PRIVACY.md) or <https://jammaru.com/sakutto/privacy/>.

## Permissions

| Permission         | Why it is requested                                                                  |
| ------------------ | ------------------------------------------------------------------------------------ |
| `storage`          | Saves the target language, reading style, glossary, and other settings.              |
| `unlimitedStorage` | Keeps the downloaded model and the translation cache on the device.                  |
| `offscreen`        | Runs the translation runtime in a document whose workers outlive the service worker. |
| `activeTab`        | Reads the current page after you open the popup or use a command.                    |
| `scripting`        | Injects the content script into the active tab after you ask for a translation.      |
| `contextMenus`     | Adds page, selection, image, and PDF translation to the right-click menu.            |

The release package asks for no install-time host permissions. Optional host permissions (`https://*/*` and `http://*/*`) are requested only when you turn on automatic translation for a site, enable video captions, add a custom caption site, or enable the Gmail/Outlook mail banner. Nothing is granted for every site at install time. The PDF reader adds no permission: it reads the file from the origin the `activeTab` grant already covers. A PDF on a GitHub preview page may need the optional all-sites grant because GitHub redirects the file to its download host. Access to a local server is also optional.

## Development

Requirements: **Node.js 24+**, **pnpm 12**, and Docker for the bundled wllama build.

```bash
pnpm install
pnpm build:wllama   # once, with Docker; see docs/BUILDING.md
pnpm verify:wllama
pnpm build          # .output/chrome-mv3
pnpm build:firefox  # .output/firefox-mv3
```

<details>
<summary><strong>Build and package details</strong></summary>

`pnpm build:wllama` compiles the pinned wllama commit `d275dac` inside the `emscripten/emsdk:4.0.20` container. The wasm, workers, and model weights are not committed. `pnpm build` and `pnpm zip` refuse to run until that build has been verified. `pnpm zip` also checks that the package contains the runtime and licence texts, and that it does not contain model weights, source maps, or install-time host permissions.

```bash
pnpm dev            # development build
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm test:e2e       # local fixtures; does not download the model
pnpm zip            # Chrome Web Store zip in .output
pnpm zip:firefox    # Firefox zip; then pnpm source:firefox for the AMO source zip
```

`pnpm build` copies the pinned `pdfjs-dist` build into the package first (`pnpm pdfjs` runs that step alone). The reader loads it from a packaged file because pdf.js resolves its worker, CMaps, and standard font substitutes relative to itself.

`pnpm test:e2e` builds a test package that translates inside the page. That package is not the release build, and the release build does not include the test translator.

`pnpm icons` regenerates the PNG icons from `scripts/generate-icons.mjs`. `pnpm i18n:check` compares every catalog in `public/_locales` against English for missing keys, placeholder tokens, and empty messages. `pnpm i18n:draft <catalog> <language>` drafts a catalog with the same PLaMo model the extension ships. Both are described in [docs/TRANSLATING.md](docs/TRANSLATING.md).

</details>

<details>
<summary><strong>Page benchmarks</strong></summary>

`pnpm bench` loads the built extension in headless Chromium (Playwright's Chrome for Testing build, because branded Chrome refuses `--load-extension`) and translates four fixed local pages with the real 0.8B model: a long article, a news article, a docs page, and a client-rendered page. It also runs a short engine probe for time to first token and output speed. Pass `--pages-only`, `--engine-only`, or `--sweep` (thread, context, and batch sizes). The model is cached under `bench/.cache/` after a SHA-256 check. Build with `SAKUTTO_E2E_REAL=1 pnpm build` first so the harness can script the local pages. Results are written to `bench/results/`.

`pnpm bench:mock` and `pnpm bench:live` measure whole pages the way a reader experiences them, on 10 fixtures in [bench/pages](bench/pages) that each isolate a different cost (a long article, a short lead with a long tail, many short cards, one very long paragraph, a sidebar, mixed UI, a headline inside the article header, late-mounted content, a dense table with short links, and a 1,200+ block manual). Every run appends to `bench/history/pages.jsonl`, so a later commit can be diffed against an earlier one on the same pages. `pnpm bench:serve` opens those fixtures in your own browser. See [bench/README.md](bench/README.md) for the metrics, the mock-versus-live distinction, and how to add a fixture.

</details>

<details>
<summary><strong>PDF layout bench</strong></summary>

`bench/pdf/paper.html` is an original two-column academic paper written for this repository, and `scripts/bench/build-pdf-fixtures.ts` prints it to `bench/pdf/paper.pdf` with a real text layer (font subsets, per-glyph positions, a table, and a figure), plus `bench/pdf/scan.pdf`, the same layout as one bitmap per page with no text layer. Both are committed: they are our own text, so they are small and stay under the MIT licence.

Layout quality is checked at two speeds:

- **Fast, in CI.** `pnpm test` runs synthetic pages (two-column prose, display equations, figure labels versus axis ticks, tables, listings, running footers, image-only pages) through the same cut, fit, and overlap rules the reader uses, with a deterministic stub translator that expands like Japanese. No model is loaded. `pnpm bench:pdf:layout` runs that path on the committed PDF fixtures; it should finish in a few seconds.
- **Slow, on a machine with the model.** `pnpm bench:pdf` loads the built extension, opens a fixture through the real `pdf:open` path, and translates with PLaMo. Use `--pages N` to bound a long file, `--shot-page N` to screenshot one page, and `--keep-cache` to reuse translations already in the profile.

```bash
pnpm test                 # includes the layout-only PDF checks
pnpm bench:pdf:layout     # committed fixtures, stub translator, no model
pnpm bench:build:live     # the build the live bench loads
pnpm bench:pdf            # 8 threads, real model
pnpm bench:pdf --threads 4
pnpm bench:pdf --page scan   # the bitmap fixture, which must report no text
pnpm bench:pdf --keep-cache  # reuse translations already in the profile
```

**One model, downloaded once.** The profile at `bench/.cache/pdf-profile` keeps what the extension stored in it, so the 546 MB model is fetched on the first run and loaded from disk afterwards; a later run prints `loaded from the profile` and requests nothing. The extension is always staged at `bench/.cache/ext-live` because an unpacked extension's ID comes from its path, and its private file system is keyed by that ID — loading a build from a second path would put a second copy of the model in the same profile. The run reports how many copies it found (`1 copy of the model on disk`) and warns when it is more. Delete the profile directory to start from nothing.

</details>

## Libraries

Reusable parts of Sakutto are published on npm as separate `@sakutto/*` packages, so other applications can use only the pieces they need. The browser extension remains the main product.

| Package                                                                            | Purpose                                                                                                                         |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| [`@sakutto/core`](https://www.npmjs.com/package/@sakutto/core)                     | Runtime-independent PLaMo translation pipeline for Sakutto: prompts, batching, scheduling, caching, and a local-server runtime. |
| [`@sakutto/models`](https://www.npmjs.com/package/@sakutto/models)                 | Verified PLaMo and PP-OCRv6 model downloads with resumable storage adapters for Sakutto.                                        |
| [`@sakutto/runtime-wllama`](https://www.npmjs.com/package/@sakutto/runtime-wllama) | Browser runtime for running PLaMo GGUF models with Sakutto's patched wllama build.                                              |
| [`@sakutto/ocr`](https://www.npmjs.com/package/@sakutto/ocr)                       | Pure PP-OCRv6 pipeline and ONNX Runtime Web adapter for Sakutto.                                                                |
| [`@sakutto/pdf`](https://www.npmjs.com/package/@sakutto/pdf)                       | Pure PDF layout and text fitting helpers extracted from Sakutto's PDF reader.                                                   |

| Use case                              | Install                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------ |
| Browser translation with PLaMo        | `npm install @sakutto/core @sakutto/models @sakutto/runtime-wllama`      |
| Browser OCR with PP-OCRv6             | `npm install @sakutto/core @sakutto/models @sakutto/ocr onnxruntime-web` |
| OpenAI-compatible local server client | `npm install @sakutto/core`                                              |
| PDF layout and text fitting helpers   | `npm install @sakutto/pdf`                                               |

See the [npm SDK documentation](https://sakutto.jammaru.com/en/docs/sdk/) and the runnable [examples](examples/) for browser and Node.js setups. The package code is MIT-licensed, but model weights are not included; PLaMo remains under the PLaMo Community License, which users must review and accept before a model download.

Each package has its own README under [`packages/`](packages/) (`packages/<name>/README.md`); the design rationale is in [`docs/design/core-library.md`](docs/design/core-library.md). All five packages share one semver and are versioned independently from the extension with Changesets, then released from a `libs-v*` tag; see [`docs/RELEASING.md`](docs/RELEASING.md).

## Contributing

Issues are welcome, and pull requests are very welcome. Open an [Issue](https://github.com/jammaru/sakutto/issues) first, then a pull request for that Issue if you can — that path is fully welcome, and an Issue by itself is also enough. Please use the issue forms and do not paste private page content. Questions are often faster in [Discord](https://discord.gg/pdSRBaSr38).

- [CONTRIBUTING.md](CONTRIBUTING.md) (日本語: [CONTRIBUTING.ja.md](CONTRIBUTING.ja.md))
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [SECURITY.md](SECURITY.md)
- [docs/TRANSLATING.md](docs/TRANSLATING.md) for interface translations

## Support

There is no monetisation point in Sakutto. It is completely free, with no ads and no paid features.

I started it because I wanted a translation extension like this myself, and I published it because it turned out to be needed by more people than I expected. I have no plans to charge for it or to add ads.

Continuing development still takes time and money, so I opened GitHub Sponsors. If you like Sakutto, I would be glad of your support.

- **$5 a month (Supporter)**: a plan for cheering on Sakutto's ongoing development.
- **$10 a month (Backer)**: for anyone who wants to back it further. The amount changes nothing about the software.
- **One-time**: any amount, once, if a subscription is more than you need.

Neither tier adds limited features or priority support. The money goes towards new features, translation quality and speed, and ongoing maintenance. Whether you sponsor or not, Sakutto stays completely free and open source. <https://github.com/sponsors/jammaru>

## Contributors

Thank you to everyone who has contributed to Sakutto. Issues and pull requests are very welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

<a href="https://github.com/sabopura"><img src="https://github.com/sabopura.png?size=120" width="60" height="60" alt="sabopura" title="sabopura"></a>
<a href="https://github.com/Seyamalam"><img src="https://github.com/Seyamalam.png?size=120" width="60" height="60" alt="Seyamalam" title="Seyamalam"></a>
<a href="https://github.com/TKY-27"><img src="https://github.com/TKY-27.png?size=120" width="60" height="60" alt="TKY-27" title="TKY-27"></a>
<a href="https://github.com/4ltena"><img src="https://github.com/4ltena.png?size=120" width="60" height="60" alt="4ltena" title="4ltena"></a>
<a href="https://github.com/kiyoka"><img src="https://github.com/kiyoka.png?size=120" width="60" height="60" alt="kiyoka" title="kiyoka"></a>
<a href="https://github.com/KuljeetSinghXDA"><img src="https://github.com/KuljeetSinghXDA.png?size=120" width="60" height="60" alt="KuljeetSinghXDA" title="KuljeetSinghXDA"></a>
<a href="https://github.com/RateteDev"><img src="https://github.com/RateteDev.png?size=120" width="60" height="60" alt="RateteDev" title="RateteDev"></a>
<a href="https://github.com/jyhro"><img src="https://github.com/jyhro.png?size=120" width="60" height="60" alt="jyhro" title="jyhro"></a>
<a href="https://github.com/fuu-6666"><img src="https://github.com/fuu-6666.png?size=120" width="60" height="60" alt="fuu-6666" title="fuu-6666"></a>

## Sponsors

Thank you to everyone sponsoring Sakutto. Your support keeps development going.

[![Sponsor](https://img.shields.io/badge/Sponsor-%E2%9D%A4-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/jammaru)

<a href="https://github.com/hykw"><img src="https://github.com/hykw.png?size=120" width="60" height="60" alt="hykw" title="hykw"></a>

<!-- Maintainer: add sponsor avatars below, one per line, for example:
<a href="https://github.com/USER"><img src="https://github.com/USER.png" width="60" alt="USER"></a>
-->

## Licenses

- **Project code:** MIT. See [LICENSE](LICENSE). Copyright 2026 jammaru.
- **PLaMo 3 Translate:** PLaMo Community License. The texts are in `licenses/PLaMo-Community-License-ja.txt` and `licenses/PLaMo-Community-License-en.txt`, and the same copies are packed into the extension. Personal and academic use needs no registration. Under Article 3, commercial use is allowed only with prior registration on PFN's form (<https://forms.gle/mTL8tBLrMYXKNZD56>) and income or sales for you or your affiliates of no more than 1 billion yen in the most recent fiscal year; otherwise commercial use needs a separate commercial licence from PFN. This repository's MIT licence covers Sakutto's own code, not the model weights.
- **pdf.js (`pdfjs-dist`):** Apache-2.0. The packaged copy is pinned in `package.json`, its files and SHA-256 hashes are recorded in `public/vendor/pdfjs/pdfjs-build.json`, and its licence is packed with the CMaps' and standard fonts' own licences.
- **llama.cpp, wllama, the Emscripten runtime, the Dawn WebGPU library, and Svelte:** see [NOTICE](NOTICE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- `scripts/bench/fixtures/kyoto.html` is a CC BY-SA 4.0 Wikipedia derivative. It is not covered by the MIT licence and is not part of the extension package.

Japanese documentation: [README.ja.md](README.ja.md).
