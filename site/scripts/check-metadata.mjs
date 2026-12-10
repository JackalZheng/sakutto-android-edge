import { readFile } from 'node:fs/promises';

const origin = 'https://sakutto.jammaru.com';
const pages = [
  {
    file: '.cloudflare/output/v1/workers/default/assets/index.html',
    canonical: `${origin}/`,
    hreflang: { ja: `${origin}/`, en: `${origin}/en/`, 'x-default': `${origin}/` },
    ogImage: `${origin}/og-ja.jpg`,
  },
  {
    file: '.cloudflare/output/v1/workers/default/assets/en/index.html',
    canonical: `${origin}/en/`,
    hreflang: { ja: `${origin}/`, en: `${origin}/en/`, 'x-default': `${origin}/` },
    ogImage: `${origin}/og-en.jpg`,
  },
  {
    file: '.cloudflare/output/v1/workers/default/assets/privacy/index.html',
    canonical: `${origin}/privacy/`,
    hreflang: {
      ja: `${origin}/privacy/`,
      en: `${origin}/en/privacy/`,
      'x-default': `${origin}/privacy/`,
    },
    ogImage: `${origin}/og-ja.jpg`,
  },
  {
    file: '.cloudflare/output/v1/workers/default/assets/en/privacy/index.html',
    canonical: `${origin}/en/privacy/`,
    hreflang: {
      ja: `${origin}/privacy/`,
      en: `${origin}/en/privacy/`,
      'x-default': `${origin}/privacy/`,
    },
    ogImage: `${origin}/og-en.jpg`,
  },
];

const docsPages = [
  'docs',
  'docs/extension',
  'docs/extension/setup',
  'docs/extension/usage',
  'docs/sdk',
  'docs/sdk/browser',
  'docs/sdk/node',
];
const docsOgImage = `${origin}/og-docs.png`;
const docsOgAlt = 'Sakutto Docs';

function attribute(tag, name) {
  return tag.match(new RegExp(`\\b${name}=["']([^"']*)["']`))?.[1];
}

function tag(html, pattern) {
  return html.match(pattern)?.[0];
}

function metaContent(html, attributeName, value) {
  return attribute(
    tag(html, new RegExp(`<meta\\b[^>]*\\b${attributeName}=["']${value}["'][^>]*>`)) ?? '',
    'content',
  );
}

const failures = [];

for (const page of pages) {
  const html = await readFile(new URL(`../${page.file}`, import.meta.url), 'utf8');
  const canonical = attribute(tag(html, /<link\b[^>]*\brel=["']canonical["'][^>]*>/) ?? '', 'href');
  if (canonical !== page.canonical) {
    failures.push(
      `${page.file}: canonical is ${canonical ?? 'missing'}, expected ${page.canonical}`,
    );
  }

  for (const [locale, expected] of Object.entries(page.hreflang)) {
    const alternate = attribute(
      tag(html, new RegExp(`<link\\b[^>]*\\bhreflang=["']${locale}["'][^>]*>`)) ?? '',
      'href',
    );
    if (alternate !== expected) {
      failures.push(
        `${page.file}: hreflang ${locale} is ${alternate ?? 'missing'}, expected ${expected}`,
      );
    }
  }

  const ogUrl = attribute(
    tag(html, /<meta\b[^>]*\bproperty=["']og:url["'][^>]*>/) ?? '',
    'content',
  );
  if (ogUrl !== page.canonical) {
    failures.push(`${page.file}: og:url is ${ogUrl ?? 'missing'}, expected ${page.canonical}`);
  }

  const ogImage = metaContent(html, 'property', 'og:image');
  if (ogImage !== page.ogImage) {
    failures.push(`${page.file}: og:image is ${ogImage ?? 'missing'}, expected ${page.ogImage}`);
  }
}

const docsOgTags = [
  ['property', 'og:image', docsOgImage],
  ['property', 'og:image:width', '1200'],
  ['property', 'og:image:height', '630'],
  ['property', 'og:image:alt', docsOgAlt],
  ['name', 'twitter:card', 'summary_large_image'],
  ['name', 'twitter:image', docsOgImage],
  ['name', 'twitter:image:alt', docsOgAlt],
];

for (const localePath of ['', 'en/']) {
  for (const page of docsPages) {
    const file = `.cloudflare/output/v1/workers/default/assets/${localePath}${page}/index.html`;
    const html = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
    for (const [attributeName, name, expected] of docsOgTags) {
      const actual = metaContent(html, attributeName, name);
      if (actual !== expected) {
        failures.push(`${file}: ${name} is ${actual ?? 'missing'}, expected ${expected}`);
      }
    }
  }
}

if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exit(1);
}

console.log(`metadata ok for ${pages.length + docsPages.length * 2} pages`);
