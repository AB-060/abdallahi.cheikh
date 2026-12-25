import { useEffect, useState } from 'react';
import snapshot from '../content/github-projects.json';
import { profile } from '../content/profile';

/**
 * GitHub projects. The page renders the committed snapshot immediately (so it never depends on
 * GitHub being up), then asks the public API once per session for fresher data: new described
 * repositories appear, edited descriptions update, deleted or emptied ones disappear.
 * No token: public data only. Any failure leaves the snapshot in place.
 */

export interface GithubProject {
  name: string;
  description: string;
  url: string;
  homepage: string | null;
  language: string | null;
  mainLanguage: string | null;
  topics: string[];
  pushedAt: string;
}

export type SyncStatus = 'snapshot' | 'checking' | 'live' | 'unavailable';

interface ApiRepo {
  name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  language: string | null;
  topics?: string[];
  pushed_at: string;
  fork: boolean;
  owner: { login: string };
}

const CACHE_KEY = 'gh-repos-v1';
const CACHE_MS = 30 * 60_000;
const cfg = profile.github;

/** featured first (in their order), then by latest activity */
export function orderProjects(list: GithubProject[]): GithubProject[] {
  const rank = (n: string) => {
    const i = cfg.featured.indexOf(n);
    return i === -1 ? Infinity : i;
  };
  return [...list].sort((a, b) => rank(a.name) - rank(b.name) || b.pushedAt.localeCompare(a.pushedAt));
}

/** Combine the live list with the snapshot (which knows each repository's real main language). */
export function mergeLive(base: GithubProject[], live: ApiRepo[]): GithubProject[] {
  const known = new Map(base.map((p) => [p.name, p]));
  const out: GithubProject[] = [];
  for (const r of live) {
    const description = (r.description || '').trim();
    if (r.fork || !description || cfg.exclude.includes(r.name) || r.owner.login !== cfg.user) continue;
    const prev = known.get(r.name);
    out.push({
      name: r.name,
      description,
      url: r.html_url,
      homepage: r.homepage || null,
      language: r.language,
      // Flutter repositories: keep Dart from the snapshot (GitHub labels them by their C++ runners)
      mainLanguage: prev && prev.language === r.language ? prev.mainLanguage : r.language,
      topics: r.topics ?? [],
      pushedAt: r.pushed_at,
    });
  }
  return out;
}

async function fetchLive(signal: AbortSignal): Promise<ApiRepo[]> {
  try {
    const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
    if (cached && Date.now() - cached.t < CACHE_MS && Array.isArray(cached.repos)) return cached.repos;
  } catch {
    /* storage unavailable */
  }
  const res = await fetch(`https://api.github.com/users/${cfg.user}/repos?per_page=100&type=owner&sort=pushed`, {
    headers: { Accept: 'application/vnd.github+json' },
    signal,
  });
  if (!res.ok) throw new Error(`GitHub responded ${res.status}`);
  const repos = (await res.json()) as ApiRepo[];
  if (!Array.isArray(repos)) throw new Error('unexpected response');
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), repos }));
  } catch {
    /* storage full or blocked */
  }
  return repos;
}

export function useGithubProjects(enabled = true) {
  const base = snapshot.projects as GithubProject[];
  const [state, setState] = useState<{ projects: GithubProject[]; status: SyncStatus; at: string }>({
    projects: orderProjects(base),
    status: enabled ? 'checking' : 'snapshot',
    at: snapshot.fetchedAt,
  });

  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    fetchLive(ctrl.signal)
      .then((live) => setState({ projects: orderProjects(mergeLive(base, live)), status: 'live', at: new Date().toISOString() }))
      .catch(() => setState((s) => ({ ...s, status: 'unavailable' })))
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [enabled, base]);

  return state;
}

/** Tidy a GitHub description for display without changing its words. */
export function displayDescription(d: string): string {
  let t = d.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\s+/g, ' ').trim();
  // GitHub caps descriptions at 350 characters; mark a cut-off sentence instead of leaving it dangling
  if (t.length >= 340 && !/[.!?…)]$/.test(t)) t = t.replace(/\s+\S*$/, '') + '…';
  return t;
}

export function liveLabel(url: string): string {
  try {
    return /\.vercel\.app$|\.netlify\.app$|\.github\.io$/.test(new URL(url).hostname) ? 'Live site' : 'Homepage';
  } catch {
    return 'Homepage';
  }
}
