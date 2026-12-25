/**
 * Refresh src/content/github-projects.json from the public GitHub API.
 *
 *   npm run sync:github
 *
 * Rules (the same as the in-browser refresh in src/lib/github.ts):
 * - every repository owned by the user, not a fork, with a non-empty description, is listed,
 *   except the ones in `profile.github.exclude`;
 * - repositories without a description are NOT listed; they are written to `withoutDescription`
 *   so they can be reviewed by hand;
 * - "main language": GitHub labels Flutter apps by their generated desktop runners (C++, CMake);
 *   when the repository has a pubspec.yaml the app code is Dart, so Dart is used instead.
 *
 * No token is needed for public data. If GITHUB_TOKEN is set in the environment it is used for a
 * higher rate limit; it is only read by this Node script and never reaches the website.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/content/github-projects.json');
const USER = 'AB-060';
const EXCLUDE = new Set(['AB-060', 'abdallahi.cheikh']);

const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'portfolio-sync', 'X-GitHub-Api-Version': '2022-11-28' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function get(url) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res.json();
}

const repos = [];
for (let page = 1; ; page++) {
  const batch = await get(`https://api.github.com/users/${USER}/repos?per_page=100&type=owner&page=${page}`);
  repos.push(...batch);
  if (batch.length < 100) break;
}

const listed = [];
const withoutDescription = [];
for (const r of repos) {
  if (r.fork || EXCLUDE.has(r.name)) continue;
  const description = (r.description || '').trim();
  if (!description) {
    withoutDescription.push({ name: r.name, url: r.html_url, language: r.language, homepage: r.homepage || null });
    continue;
  }
  let files = [];
  try {
    files = (await get(`https://api.github.com/repos/${USER}/${r.name}/contents`)).map((f) => f.name);
  } catch {
    /* empty repository: no contents */
  }
  listed.push({
    name: r.name,
    description,
    url: r.html_url,
    homepage: r.homepage || null,
    language: r.language,
    mainLanguage: files.includes('pubspec.yaml') ? 'Dart' : r.language,
    topics: r.topics || [],
    pushedAt: r.pushed_at,
  });
}

listed.sort((a, b) => b.pushedAt.localeCompare(a.pushedAt));
const data = { user: USER, fetchedAt: new Date().toISOString(), totalPublicRepos: repos.length, projects: listed, withoutDescription };
fs.writeFileSync(OUT, JSON.stringify(data, null, 2) + '\n');
console.log(`${repos.length} public repositories; ${listed.length} listed; ${withoutDescription.length} without a description (not listed):`);
for (const w of withoutDescription) console.log(`  - ${w.name}`);
