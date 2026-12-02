export interface ContributionSkyline {
  /** Contribution totals for the last 52 weeks, oldest first. */
  weeks: number[];
  total: number;
  username: string;
}

interface ContributionDay {
  date: string;
  count: number;
}

/** Extracts "user" from a profile URL like https://github.com/user */
export function githubUsernameFromUrl(url?: string | null): string | null {
  if (!url) return null;
  const match = url.match(/github\.com\/([A-Za-z0-9-]+)/i);
  return match ? match[1] : null;
}

/**
 * Fetches the public contribution calendar and folds it into 52 weekly totals.
 * Returns null on any failure so the city can fall back to a generated skyline.
 */
export async function getContributionSkyline(username: string | null): Promise<ContributionSkyline | null> {
  if (!username) return null;

  try {
    const response = await fetch(
      `https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(username)}?y=last`,
      { next: { revalidate: 60 * 60 * 6 }, signal: AbortSignal.timeout(5000) },
    );
    if (!response.ok) return null;

    const payload = (await response.json()) as { contributions?: ContributionDay[] };
    const days = (payload.contributions ?? [])
      .filter((day) => typeof day?.count === 'number' && typeof day?.date === 'string')
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-364);
    if (days.length < 7) return null;

    const weeks: number[] = [];
    for (let i = 0; i < days.length; i += 7) {
      weeks.push(days.slice(i, i + 7).reduce((sum, day) => sum + day.count, 0));
    }
    while (weeks.length < 52) weeks.unshift(0);

    return { weeks, total: weeks.reduce((sum, value) => sum + value, 0), username };
  } catch (error) {
    console.error('Failed to load GitHub contributions:', error);
    return null;
  }
}
