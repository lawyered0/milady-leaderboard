"use client";

import { useEffect, useState, useCallback } from "react";
import Image from "next/image";

interface Contributor {
  login: string;
  id: number;
  avatar_url: string;
  html_url: string;
  contributions: number;
  lastCommitDate: string | null;
  recentCommits: number;
}

interface ApiResponse {
  contributors: Contributor[];
  updatedAt: string;
  repoUrl: string;
  error?: string;
}

const REFRESH_INTERVAL = 60_000; // 60 seconds

function formatDate(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function timeAgo(iso: string) {
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function MedalBadge({ rank }: { rank: number }) {
  if (rank === 1) return <span className="text-2xl" title="1st place">🥇</span>;
  if (rank === 2) return <span className="text-2xl" title="2nd place">🥈</span>;
  if (rank === 3) return <span className="text-2xl" title="3rd place">🥉</span>;
  return (
    <span className="w-8 h-8 flex items-center justify-center text-sm font-bold text-zinc-500 dark:text-zinc-400">
      #{rank}
    </span>
  );
}

function ContributorRow({ contributor, rank, animate }: { contributor: Contributor; rank: number; animate: boolean }) {
  const isTopThree = rank <= 3;
  return (
    <a
      href={contributor.html_url}
      target="_blank"
      rel="noopener noreferrer"
      className={`
        group flex items-center gap-4 px-5 py-4 rounded-2xl transition-all duration-300
        hover:scale-[1.01] hover:shadow-lg
        ${isTopThree
          ? "bg-gradient-to-r from-violet-50 to-fuchsia-50 dark:from-violet-950/40 dark:to-fuchsia-950/40 border border-violet-200/60 dark:border-violet-800/40"
          : "bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 hover:border-violet-200 dark:hover:border-violet-800"}
        ${animate ? "opacity-0 translate-y-2" : "opacity-100 translate-y-0"}
      `}
      style={{ animationDelay: `${rank * 40}ms` }}
    >
      {/* Rank */}
      <div className="w-10 flex-shrink-0 flex items-center justify-center">
        <MedalBadge rank={rank} />
      </div>

      {/* Avatar */}
      <div className="relative flex-shrink-0">
        <div className={`
          w-12 h-12 rounded-full overflow-hidden ring-2 transition-all
          ${isTopThree ? "ring-violet-400 dark:ring-violet-600" : "ring-zinc-200 dark:ring-zinc-700 group-hover:ring-violet-400"}
        `}>
          <Image
            src={contributor.avatar_url}
            alt={contributor.login}
            width={48}
            height={48}
            className="object-cover"
            unoptimized
          />
        </div>
        {contributor.recentCommits > 0 && (
          <span className="absolute -top-1 -right-1 w-4 h-4 bg-green-400 rounded-full border-2 border-white dark:border-zinc-900" title="Active in last 30 days" />
        )}
      </div>

      {/* Name + recent badge */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {contributor.login}
          </span>
          {contributor.recentCommits > 0 && (
            <span className="text-xs bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-400 px-2 py-0.5 rounded-full font-medium">
              +{contributor.recentCommits} this month
            </span>
          )}
        </div>
        <div className="text-xs text-zinc-400 dark:text-zinc-500 mt-0.5">
          Last commit: {formatDate(contributor.lastCommitDate)}
        </div>
      </div>

      {/* Contribution count */}
      <div className="text-right flex-shrink-0">
        <div className={`text-xl font-bold tabular-nums ${isTopThree ? "text-violet-600 dark:text-violet-400" : "text-zinc-700 dark:text-zinc-300"}`}>
          {contributor.contributions.toLocaleString()}
        </div>
        <div className="text-xs text-zinc-400 dark:text-zinc-500">commits</div>
      </div>
    </a>
  );
}

function SkeletonRow({ index }: { index: number }) {
  return (
    <div
      className="flex items-center gap-4 px-5 py-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 animate-pulse"
      style={{ animationDelay: `${index * 80}ms` }}
    >
      <div className="w-10 h-8 bg-zinc-200 dark:bg-zinc-800 rounded-md" />
      <div className="w-12 h-12 rounded-full bg-zinc-200 dark:bg-zinc-800 flex-shrink-0" />
      <div className="flex-1 space-y-2">
        <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded w-32" />
        <div className="h-3 bg-zinc-100 dark:bg-zinc-800/60 rounded w-24" />
      </div>
      <div className="space-y-1 text-right">
        <div className="h-6 bg-zinc-200 dark:bg-zinc-800 rounded w-12 ml-auto" />
        <div className="h-3 bg-zinc-100 dark:bg-zinc-800/60 rounded w-10 ml-auto" />
      </div>
    </div>
  );
}

export default function Home() {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(REFRESH_INTERVAL / 1000);
  const [animateRows, setAnimateRows] = useState(false);

  const fetchData = useCallback(async (showAnimation = false) => {
    try {
      if (showAnimation) setAnimateRows(true);
      const res = await fetch("/api/contributors", { cache: "no-store" });
      if (!res.ok) throw new Error("API error");
      const json: ApiResponse = await res.json();
      if (json.error) throw new Error(json.error);
      setData(json);
      setLastRefresh(new Date().toISOString());
      setError(null);
      if (showAnimation) {
        setTimeout(() => setAnimateRows(false), 50);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData(true);
    const interval = setInterval(() => fetchData(true), REFRESH_INTERVAL);
    return () => clearInterval(interval);
  }, [fetchData]);

  // Countdown timer
  useEffect(() => {
    setCountdown(REFRESH_INTERVAL / 1000);
    const tick = setInterval(() => {
      setCountdown((c) => (c <= 1 ? REFRESH_INTERVAL / 1000 : c - 1));
    }, 1000);
    return () => clearInterval(tick);
  }, [lastRefresh]);

  const totalCommits = data?.contributors.reduce((s, c) => s + c.contributions, 0) ?? 0;
  const activeContributors = data?.contributors.filter((c) => c.recentCommits > 0).length ?? 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-zinc-50 via-white to-violet-50/30 dark:from-zinc-950 dark:via-zinc-900 dark:to-violet-950/20">
      <div className="max-w-2xl mx-auto px-4 py-12">

        {/* Header */}
        <div className="mb-10 text-center">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-violet-600 dark:text-violet-400 bg-violet-100 dark:bg-violet-900/40 px-3 py-1.5 rounded-full mb-4">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-violet-500"></span>
            </span>
            Live · Refreshes every 60s
          </div>

          <h1 className="text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 mb-2">
            Contributor Leaderboard
          </h1>
          <a
            href="https://github.com/milady-ai/milady"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm text-zinc-500 dark:text-zinc-400 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
            </svg>
            milady-ai/milady
          </a>
        </div>

        {/* Stats bar */}
        {!loading && data && (
          <div className="grid grid-cols-3 gap-3 mb-6">
            {[
              { label: "Contributors", value: data.contributors.length },
              { label: "Total Commits", value: totalCommits.toLocaleString() },
              { label: "Active (30d)", value: activeContributors },
            ].map(({ label, value }) => (
              <div key={label} className="bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 rounded-2xl px-4 py-3 text-center">
                <div className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">{value}</div>
                <div className="text-xs text-zinc-400 dark:text-zinc-500 mt-0.5">{label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Error state */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-2xl text-red-600 dark:text-red-400 text-sm text-center">
            Failed to load contributors. Retrying soon.
          </div>
        )}

        {/* Leaderboard list */}
        <div className="space-y-2">
          {loading
            ? Array.from({ length: 8 }).map((_, i) => <SkeletonRow key={i} index={i} />)
            : data?.contributors.map((contributor, index) => (
                <ContributorRow
                  key={contributor.id}
                  contributor={contributor}
                  rank={index + 1}
                  animate={animateRows}
                />
              ))}
        </div>

        {/* Footer */}
        <div className="mt-8 flex items-center justify-between text-xs text-zinc-400 dark:text-zinc-600">
          <span>
            {lastRefresh ? `Updated ${timeAgo(lastRefresh)}` : "Loading..."}
          </span>
          <span>Next refresh in {countdown}s</span>
        </div>
      </div>
    </div>
  );
}
