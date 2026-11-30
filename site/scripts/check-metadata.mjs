import { readFile } from 'node:fs/promises';

const origin = 'https://sakutto.jammaru.com';
const pages = [
  {
    file: '.cloudflare/output/v1/workers/default/assets/index.html',
    canonical: `${origin}/`,
    hreflang: { ja: `${origin}/`, en: `${origin}/en/`, 'x-default': `${origin}/` },
  },
  {
    file: '.cloudflare/output/v1/workers/default/assets/en/index.html',
    canonical: `${origin}/en/`,
    hreflang: { ja: `${origin}/`, en: `${origin}/en/`, 'x-default': `${origin}/` },
  },
  {
    file: '.cloudflare/output/v1/workers/default/assets/privacy/index.html',
    canonical: `${origin}/privacy/`,
    hreflang: {
      ja: `${origin}/privacy/`,
      en: `${origin}/en/privacy/`,
      'x-default': `${origin}/privacy/`,
    },
  },
  {
    file: '.cloudflare/output/v1/workers/default/assets/en/privacy/index.html',
    canonical: `${origin}/en/privacy/`,
    hreflang: {
      ja: `${origin}/privacy/`,
      en: `${origin}/en/privacy/`,
      'x-default': `${origin}/privacy/`,
    },
  },
];

function attribute(tag, name) {
  return tag.match(new RegExp(`\\b${name}=["']([^"']*)["']`))?.[1];
}

function tag(html, pattern) {
  return html.match(pattern)?.[0];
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
}

if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exit(1);
}

console.log(`metadata ok for ${pages.length} pages`);
