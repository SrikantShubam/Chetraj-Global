import crypto from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const sourceHtml = path.resolve('references/the-orbit-society-website-v1-(everything is in this).html');
const outputRoot = path.resolve('public/assets/reference-extract');
const productsDir = path.join(outputRoot, 'products');
const uiDir = path.join(outputRoot, 'ui');

const html = await readFile(sourceHtml, 'utf8');

await mkdir(productsDir, { recursive: true });
await mkdir(uiDir, { recursive: true });

const seen = new Map();
const manifest = [];

const slugify = (value, fallback) => {
  const slug = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

  return slug || fallback;
};

const attrsFrom = (tag) => {
  const attrs = {};
  for (const match of tag.matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? '';
  }
  return attrs;
};

const parseDataUri = (uri) => {
  const match = uri.match(/^data:([^;,]+)(?:;[^,]*)?;base64,(.*)$/s);
  if (!match) return null;
  return {
    mime: match[1].toLowerCase(),
    buffer: Buffer.from(match[2].replace(/\s+/g, ''), 'base64'),
  };
};

const shouldTreatAsProduct = ({ alt, context }) => {
  const haystack = `${alt} ${context}`.toLowerCase();
  return /\b(product|prod|card|cat|collection|shop|tops|bottoms|accessories|pieces|tee|shirt|hoodie|cargo|cap|jacket|look)\b/.test(haystack);
};

async function writeImage({ uri, alt, source, index, context = '' }) {
  const parsed = parseDataUri(uri);
  if (!parsed || !parsed.mime.startsWith('image/')) return;

  const hash = crypto.createHash('sha1').update(parsed.buffer).digest('hex').slice(0, 12);
  if (seen.has(hash)) {
    manifest.push({ ...seen.get(hash), duplicateSource: source, duplicateAlt: alt || '' });
    return;
  }

  const isSvg = parsed.mime === 'image/svg+xml';
  const isRaster = !isSvg;
  const category = shouldTreatAsProduct({ alt, context }) ? 'products' : 'ui';
  const dir = category === 'products' ? productsDir : uiDir;
  const baseName = `${String(index).padStart(3, '0')}-${slugify(alt, source)}-${hash}`;
  const fileName = isRaster ? `${baseName}.webp` : `${baseName}.svg`;
  const outPath = path.join(dir, fileName);

  if (isRaster) {
    await sharp(parsed.buffer)
      .webp({ quality: 90, effort: 5 })
      .toFile(outPath);
  } else {
    await writeFile(outPath, parsed.buffer);
  }

  const record = {
    index,
    category,
    source,
    alt: alt || '',
    mime: parsed.mime,
    hash,
    file: path.relative(path.resolve('.'), outPath).replaceAll('\\', '/'),
  };

  seen.set(hash, record);
  manifest.push(record);
}

let index = 1;

for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
  const tag = match[0];
  const attrs = attrsFrom(tag);
  const src = attrs.src || '';
  if (!src.startsWith('data:image/')) continue;

  const start = Math.max(0, match.index - 600);
  const end = Math.min(html.length, match.index + tag.length + 600);
  await writeImage({
    uri: src,
    alt: attrs.alt || attrs.title || '',
    source: 'img',
    index: index++,
    context: html.slice(start, end),
  });
}

for (const match of html.matchAll(/url\((["']?)(data:image\/[^)"']+)\1\)/gi)) {
  await writeImage({
    uri: match[2],
    alt: '',
    source: 'css-url',
    index: index++,
    context: html.slice(Math.max(0, match.index - 300), Math.min(html.length, match.index + 300)),
  });
}

manifest.sort((a, b) => a.index - b.index);
await writeFile(path.join(outputRoot, 'manifest.json'), JSON.stringify(manifest, null, 2));

const counts = manifest.reduce((acc, item) => {
  if (item.duplicateSource) {
    acc.duplicates += 1;
  } else {
    acc.total += 1;
    acc[item.category] = (acc[item.category] || 0) + 1;
  }
  return acc;
}, { total: 0, products: 0, ui: 0, duplicates: 0 });

console.log(JSON.stringify({
  source: path.relative(path.resolve('.'), sourceHtml),
  output: path.relative(path.resolve('.'), outputRoot),
  ...counts,
}, null, 2));
