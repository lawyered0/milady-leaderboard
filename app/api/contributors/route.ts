import { NextResponse } from "next/server";

export const revalidate = 60; // revalidate every 60 seconds

interface GitHubContributor {
  login: string;
  id: number;
  avatar_url: string;
  html_url: string;
  contributions: number;
  type: string;
}

interface GitHubCommit {
  commit: {
    author: {
      date: string;
    };
    message: string;
  };
  author: {
    login: string;
  } | null;
}

interface ContributorWithDetails extends GitHubContributor {
  lastCommitDate: string | null;
  recentCommits: number;
}

async function fetchAllContributors(token?: string): Promise<GitHubContributor[]> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github.v3+json",
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let page = 1;
  const allContributors: GitHubContributor[] = [];

  while (true) {
    const res = await fetch(
      `https://api.github.com/repos/milady-ai/milady/contributors?per_page=100&page=${page}&anon=0`,
      { headers, next: { revalidate: 60 } }
    );

    if (!res.ok) break;

    const data: GitHubContributor[] = await res.json();
    if (data.length === 0) break;

    allContributors.push(...data.filter((c) => c.type !== "Bot"));
    if (data.length < 100) break;
    page++;
  }

  return allContributors;
}

async function fetchRecentActivity(token?: string): Promise<GitHubCommit[]> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github.v3+json",
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const res = await fetch(
    `https://api.github.com/repos/milady-ai/milady/commits?per_page=100&since=${since}`,
    { headers, next: { revalidate: 60 } }
  );

  if (!res.ok) return [];
  return res.json();
}

export async function GET() {
  const token = process.env.GITHUB_TOKEN;

  try {
    const [contributors, recentCommits] = await Promise.all([
      fetchAllContributors(token),
      fetchRecentActivity(token),
    ]);

    // Build a map of recent commits per user
    const recentMap: Record<string, { count: number; lastDate: string }> = {};
    for (const commit of recentCommits) {
      const login = commit.author?.login;
      if (!login) continue;
      const date = commit.commit.author.date;
      if (!recentMap[login]) {
        recentMap[login] = { count: 0, lastDate: date };
      }
      recentMap[login].count++;
      if (date > recentMap[login].lastDate) {
        recentMap[login].lastDate = date;
      }
    }

    const enriched: ContributorWithDetails[] = contributors.map((c) => ({
      ...c,
      lastCommitDate: recentMap[c.login]?.lastDate ?? null,
      recentCommits: recentMap[c.login]?.count ?? 0,
    }));

    return NextResponse.json({
      contributors: enriched,
      updatedAt: new Date().toISOString(),
      repoUrl: "https://github.com/milady-ai/milady",
    });
  } catch (err) {
    console.error("Error fetching contributors:", err);
    return NextResponse.json({ error: "Failed to fetch contributors" }, { status: 500 });
  }
}
