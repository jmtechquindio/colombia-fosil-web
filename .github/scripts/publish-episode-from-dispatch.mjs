import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { blogPosts } from '../../data.js';

const RECORD_RAW_BASE =
  'https://raw.githubusercontent.com/jmtechquindio/colombia-fosil/main/docs/registros';

const LEGACY_SLUG_MAP = {
  'ep-01-titanoboa-cerrejonensis': 'titanoboa-cerrejonensis-la-guajira-paleoceno',
  'ep-02-monquirasaurus-boyacensis': 'monquirasaurus-boyacensis-villa-de-leyva',
  'ep-03-ammonoidea': 'ammonoidea-ammonites-cretacico-colombia',
  'ep-04-formacion-paja': 'formacion-paja-mar-cretacico-villa-de-leyva',
};

const COVER_IMAGE_MAP = {
  '08': '/assets/blog/yaguarasaurus-skull.jpg',
  '10': '/assets/blog/trilobite-ordovicico.jpg',
  '11': '/assets/blog/braquiopodo-crinoideo.jpg',
  '12': '/assets/blog/ceratites-triasico.jpg',
  '13': '/assets/blog/araucaria-jurasico.jpg',
  '14': '/assets/blog/toxodon-cenozoico.jpg',
  '15': '/assets/blog/eremotherium-pleistoceno.jpg',
};

function parseCliArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--episode' && argv[i + 1]) out.episodeId = argv[++i];
    else if (argv[i] === '--record-path' && argv[i + 1]) out.recordPath = argv[++i];
  }
  return out;
}

async function loadRecord(episodeId, recordPath) {
  if (recordPath) {
    return JSON.parse(await fs.readFile(recordPath, 'utf8'));
  }
  if (process.env.RECORD_JSON) {
    return JSON.parse(process.env.RECORD_JSON);
  }
  const url = `${RECORD_RAW_BASE}/${encodeURIComponent(episodeId)}.json`;
  const token = process.env.COLOMBIA_FOSIL_TOKEN || process.env.GH_TOKEN || '';
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(
      `Unable to fetch knowledge record from ${url}: HTTP ${res.status}` +
        (!token ? ' (missing COLOMBIA_FOSIL_TOKEN for private repo)' : '')
    );
  }
  return res.json();
}

async function resolveLocalVideoUrl(repoRoot, epNum) {
  if (!epNum) return '';
  try {
    const files = await fs.readdir(path.join(repoRoot, 'assets', 'video'));
    const prefix = `ep${epNum}_`;
    const match = files.find((f) => f.startsWith(prefix) && f.endsWith('_vertical_9x16.mp4'));
    return match ? `/assets/video/${match}` : '';
  } catch {
    return '';
  }
}

function buildPostEntry(record, slug, videoUrl, coverImage) {
  const periodParts = [record.geologicalAge?.period, record.geologicalAge?.stage].filter(Boolean);
  const regionParts = [
    record.locality?.site,
    record.locality?.municipality,
    record.locality?.department,
    record.locality?.country,
  ].filter(Boolean);

  const factsSummary = [];
  if (record.scientificName) factsSummary.push({ label: 'Taxón / tema', value: record.scientificName });
  if (periodParts.length > 0) factsSummary.push({ label: 'Edad geológica', value: periodParts.join(' · ') });
  if (record.stratigraphy?.formation) {
    factsSummary.push({ label: 'Formación', value: record.stratigraphy.formation });
  }
  if (regionParts.length > 0) factsSummary.push({ label: 'Localidad', value: regionParts.join(', ') });
  if (record.specimen?.catalogNumber) {
    factsSummary.push({ label: 'Ejemplar de referencia', value: record.specimen.catalogNumber });
  }

  const claimParagraphs = (record.claims || [])
    .filter((c) => c.text)
    .map((c) => c.text);

  const sections = [
    {
      heading: 'Resumen científico verificado',
      paragraphs: [record.summary],
    },
  ];
  if (claimParagraphs.length > 0 && claimParagraphs.some((t) => t !== record.summary)) {
    sections.push({
      heading: 'Evidencia y contexto geológico',
      paragraphs: claimParagraphs,
    });
  }
  sections.push({
    heading: 'Límites científicos y trazabilidad',
    paragraphs: [
      'Toda escena animada o reconstrucción visual es un recurso artístico contextual; los datos provienen exclusivamente del registro verificado en el repositorio oficial de Colombia Fósil.',
    ],
  });

  const sources = (record.sources || [])
    .filter((s) => s.url)
    .map((s) => ({
      label: `${s.title}${s.year ? ` (${s.year})` : ''}`,
      url: s.url,
    }));

  const primaryMedia = record.mediaEvidence?.[0];
  const coverCredit =
    primaryMedia?.creditLine || 'COLOMBIA FÓSIL · Recurso ilustrativo contextual';

  const keywords = [
    record.scientificName,
    record.geologicalAge?.period,
    record.stratigraphy?.formation,
    record.locality?.department,
    'Colombia Fósil',
    'Paleontología',
  ].filter(Boolean);

  const entry = {
    slug,
    title: record.title,
    seoTitle: `${record.title} | COLOMBIA FÓSIL`,
    metaDescription: record.summary,
    keywords,
    category: 'Paleontología',
    statusBadge: 'Registro verificado',
    publishedAt: (record.updatedAt || new Date().toISOString()).slice(0, 10),
    readingTime: '3 min de lectura',
    period: periodParts.join(' · ') || 'Registro geológico de Colombia',
    region: regionParts.join(' · ') || 'Colombia',
    coverImage,
    coverAlt: `${record.title} — recurso ilustrativo contextual`,
    coverCredit,
    ...(videoUrl
      ? {
          videoUrl,
          videoPoster: coverImage,
          videoDuration: 'Short',
          videoNote:
            'Video divulgativo oficial de COLOMBIA FÓSIL. Toda escena animada es una reconstrucción artística.',
        }
      : {}),
    excerpt: record.summary,
    factsSummary,
    sections,
    faq: [],
    sources,
  };

  return entry;
}

const args = parseCliArgs(process.argv.slice(2));
const episodeId = (args.episodeId || process.env.EPISODE_ID || '').trim();
if (!episodeId) {
  throw new Error('Missing --episode <episode_id> or EPISODE_ID');
}

const repoRoot = process.cwd();
const record = await loadRecord(episodeId, args.recordPath);
if (record.editorialStatus !== 'verified') {
  throw new Error(
    `Scientific gate blocked ${record.id}: editorialStatus is '${record.editorialStatus}' (requires 'verified').`
  );
}

const normalizeTitle = (s = '') =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const slug = LEGACY_SLUG_MAP[record.id] || record.id;
const existing = blogPosts.find(
  (p) =>
    p.slug === slug ||
    p.slug === record.id ||
    (record.title && normalizeTitle(p.title) === normalizeTitle(record.title))
);
if (existing) {
  console.log(`Episode '${slug}' already exists in data.js (slug='${existing.slug}'); skipping insertion.`);
} else {
  const numMatch = String(record.id).match(/^ep-(\d{2})-/i);
  const epNum = numMatch ? numMatch[1] : '';
  const videoUrl = await resolveLocalVideoUrl(repoRoot, epNum);
  const coverImage = COVER_IMAGE_MAP[epNum] || '/assets/fosil-roca-portada.png';
  const entry = buildPostEntry(record, slug, videoUrl, coverImage);

  const dataPath = path.join(repoRoot, 'data.js');
  const dataRaw = await fs.readFile(dataPath, 'utf8');
  const anchor = '\n];\n\nexport const blogPipelineQueue';
  const altAnchor = '\r\n];\r\n\r\nexport const blogPipelineQueue';
  const usedAnchor = dataRaw.includes(anchor) ? anchor : dataRaw.includes(altAnchor) ? altAnchor : null;
  if (!usedAnchor) {
    throw new Error('Could not find blogPosts closing anchor in data.js');
  }
  const eol = usedAnchor.includes('\r\n') ? '\r\n' : '\n';
  const serialized = JSON.stringify(entry, null, 2)
    .split('\n')
    .map((line) => `  ${line}`)
    .join(eol);

  const updated = dataRaw.replace(usedAnchor, `${eol}${serialized},${usedAnchor}`);
  await fs.writeFile(dataPath, updated, 'utf8');
  console.log(`Inserted '${slug}' into data.js`);
}

execFileSync(process.execPath, [path.join(repoRoot, '.github', 'scripts', 'build-syndication.mjs')], {
  stdio: 'inherit',
});
