import fs from 'node:fs/promises';
import path from 'node:path';
import { blogPosts } from '../../data.js';

const BASE_URL = 'https://jmtechquindio.github.io/colombia-fosil-web';

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveAssetUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  return `${BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

function buildPostHtml(post) {
  const coverUrl = resolveAssetUrl(post.coverImage);
  const canonicalUrl = `${BASE_URL}/blog/${post.slug}`;
  const videoUrl = resolveAssetUrl(post.videoUrl);

  const parts = [];
  if (coverUrl) {
    parts.push(
      `<figure><img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(post.coverAlt || post.title)}" />${
        post.coverCredit ? `<figcaption>${escapeHtml(post.coverCredit)}</figcaption>` : ''
      }</figure>`
    );
  }

  parts.push(`<p><strong>${escapeHtml(post.excerpt)}</strong></p>`);

  if (Array.isArray(post.factsSummary) && post.factsSummary.length > 0) {
    parts.push('<h2>Ficha científica resumida</h2><ul>');
    for (const fact of post.factsSummary) {
      parts.push(`<li><strong>${escapeHtml(fact.label)}:</strong> ${escapeHtml(fact.value)}</li>`);
    }
    parts.push('</ul>');
  }

  for (const sec of post.sections || []) {
    if (sec.heading) parts.push(`<h2>${escapeHtml(sec.heading)}</h2>`);
    for (const p of sec.paragraphs || []) {
      parts.push(`<p>${escapeHtml(p)}</p>`);
    }
  }

  if (Array.isArray(post.faq) && post.faq.length > 0) {
    parts.push('<h2>Preguntas frecuentes</h2>');
    for (const item of post.faq) {
      parts.push(`<h3>${escapeHtml(item.question)}</h3><p>${escapeHtml(item.answer)}</p>`);
    }
  }

  if (videoUrl) {
    parts.push(
      `<h2>Video divulgativo</h2><p>Mira el video vertical del episodio en <a href="${escapeHtml(
        canonicalUrl
      )}">${escapeHtml(canonicalUrl)}</a> (${escapeHtml(post.videoDuration || 'Short')}).</p>`
    );
  }

  if (Array.isArray(post.sources) && post.sources.length > 0) {
    parts.push('<h2>Fuentes científicas y referencias DOI</h2><ul>');
    for (const src of post.sources) {
      parts.push(
        `<li><a href="${escapeHtml(src.url)}">${escapeHtml(src.label)}</a></li>`
      );
    }
    parts.push('</ul>');
  }

  parts.push(
    `<hr /><p><em>Publicado originalmente en <a href="${escapeHtml(
      canonicalUrl
    )}">COLOMBIA FÓSIL</a> — Ciencia con evidencia.</em></p>`
  );

  return parts.join('\n');
}

function buildStaticHtml(post) {
  const canonicalUrl = `${BASE_URL}/blog/${post.slug}`;
  const coverUrl = resolveAssetUrl(post.coverImage);
  const bodyHtml = buildPostHtml(post);
  const pubIso = `${post.publishedAt || '2026-11-28'}T12:00:00-05:00`;

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(post.seoTitle || post.title)}</title>
    <meta name="description" content="${escapeHtml(post.metaDescription || post.excerpt)}" />
    <meta name="author" content="COLOMBIA FÓSIL" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="${escapeHtml(post.title)}" />
    <meta property="og:description" content="${escapeHtml(post.metaDescription || post.excerpt)}" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    ${coverUrl ? `<meta property="og:image" content="${escapeHtml(coverUrl)}" />` : ''}
    <meta property="article:published_time" content="${escapeHtml(pubIso)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(post.title)}" />
    <meta name="twitter:description" content="${escapeHtml(post.metaDescription || post.excerpt)}" />
    ${coverUrl ? `<meta name="twitter:image" content="${escapeHtml(coverUrl)}" />` : ''}
  </head>
  <body>
    <main>
      <article>
        <header>
          <p>${escapeHtml(post.category || 'Paleontología')} · ${escapeHtml(post.period || '')} · ${escapeHtml(post.region || '')}</p>
          <h1>${escapeHtml(post.title)}</h1>
          <p><time datetime="${escapeHtml(pubIso)}">${escapeHtml(post.publishedAt || '')}</time> · ${escapeHtml(post.readingTime || '')}</p>
        </header>
        ${bodyHtml}
      </article>
    </main>
  </body>
</html>
`;
}

function buildRssFeed(posts) {
  const items = posts
    .map((post) => {
      const link = `${BASE_URL}/blog/${post.slug}`;
      const pubDate = new Date(`${post.publishedAt || '2026-11-28'}T12:00:00-05:00`).toUTCString();
      const html = buildPostHtml(post);
      const cats = [post.category, ...(post.keywords || []).slice(0, 4)]
        .filter(Boolean)
        .map((c) => `      <category>${escapeXml(c)}</category>`)
        .join('\n');

      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <description>${escapeXml(post.metaDescription || post.excerpt)}</description>
${cats}
      <content:encoded><![CDATA[${html}]]></content:encoded>
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>COLOMBIA FÓSIL · Blog Científico y Paleontológico</title>
    <link>${BASE_URL}/blog</link>
    <atom:link href="${BASE_URL}/feed.xml" rel="self" type="application/rss+xml" />
    <description>Divulgación científica verificada sobre paleontología, geología y patrimonio natural de Colombia.</description>
    <language>es-co</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

function buildBloggerImportXml(posts) {
  const entries = posts
    .map((post, idx) => {
      const pubIso = `${post.publishedAt || '2026-11-28'}T12:0${idx}:00-05:00`;
      const html = buildPostHtml(post);
      const tags = [post.category, ...(post.keywords || []).slice(0, 5)]
        .filter(Boolean)
        .map(
          (t) =>
            `    <category scheme="http://www.blogger.com/atom/ns#" term="${escapeXml(t)}" />`
        )
        .join('\n');

      return `  <entry>
    <id>tag:blogger.com,1999:blog-colombiafosil.post-${escapeXml(post.slug)}</id>
    <published>${escapeXml(pubIso)}</published>
    <updated>${escapeXml(pubIso)}</updated>
    <category scheme="http://schemas.google.com/g/2005#kind" term="http://schemas.google.com/blogger/2008/kind#post" />
${tags}
    <title type="text">${escapeXml(post.title)}</title>
    <content type="html">${escapeXml(html)}</content>
    <author><name>COLOMBIA FÓSIL</name></author>
  </entry>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:gd="http://schemas.google.com/g/2005">
  <id>tag:blogger.com,1999:blog-colombiafosil</id>
  <updated>${new Date().toISOString()}</updated>
  <title type="text">COLOMBIA FÓSIL</title>
  <generator version="1.0">Colombia Fósil Syndication</generator>
${entries}
</feed>
`;
}

async function main() {
  const root = process.cwd();
  const articulosDir = path.join(root, 'articulos');
  await fs.mkdir(articulosDir, { recursive: true });

  for (const post of blogPosts) {
    const html = buildStaticHtml(post);
    await fs.writeFile(path.join(articulosDir, `${post.slug}.html`), html, 'utf8');
  }

  await fs.writeFile(path.join(root, 'feed.xml'), buildRssFeed(blogPosts), 'utf8');
  await fs.writeFile(path.join(root, 'blogger-import.xml'), buildBloggerImportXml(blogPosts), 'utf8');
  console.log(`Generated ${blogPosts.length} static HTML articles, feed.xml, and blogger-import.xml.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
