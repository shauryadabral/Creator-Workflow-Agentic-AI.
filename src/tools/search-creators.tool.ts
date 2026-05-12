import { LuaTool, env } from "lua-cli";
import { z } from "zod";
import type { Platform, RawCreatorProfile } from "../utils/types";

const platformSchema = z.enum(["instagram", "tiktok", "youtube", "linkedin"]);

export class SearchCreatorsTool implements LuaTool {
  name = "search_creators";
  description =
    "Discover creator profiles from external social discovery APIs by niche/keywords and platform.";

  inputSchema = z.object({
    platform: platformSchema.describe("Target platform to discover creators on."),
    niche: z.string().min(1).describe("Niche/category (e.g. fitness, finance)."),
    seedProfileUrls: z
      .array(z.string().url())
      .optional()
      .describe(
        "Optional seed creator profile URLs to fetch metrics for. Use this for profile-by-URL APIs (e.g., RapidAPI instagram community endpoint)."
      ),
    keywords: z
      .array(z.string().min(1))
      .optional()
      .describe("Optional keywords/hashtags to refine search."),
    limit: z.number().int().min(1).max(200).default(25)
  });

  async execute(input: z.infer<typeof this.inputSchema>) {
    const apifyToken = env("APIFY_TOKEN");

    // Use Apify as primary source for Instagram — returns real follower counts
    if (input.platform === "instagram" && apifyToken) {
      return await searchViaApify(input, apifyToken);
    }

    const baseUrl = env("SOCIAL_API_BASE_URL");
    const apiKey = env("SOCIAL_API_KEY");
    if (!baseUrl || !apiKey) {
      throw new Error(
        "SOCIAL_API_BASE_URL and SOCIAL_API_KEY must be configured for creator discovery."
      );
    }

    const rapidApiHost = env("SOCIAL_API_HOST");

    const creators: RawCreatorProfile[] = [];

    if (input.platform === "instagram" && rapidApiHost) {
      const seeds = (input.seedProfileUrls ?? []).slice(0, input.limit);

      if (seeds.length === 0) {
        const searchHost = env("SOCIAL_SEARCH_API_HOST") || "instagram-scraper-stable-api.p.rapidapi.com";

        // Build query list: niche + any extra keywords + auto-expansions if needed
        const nicheExpansions: Record<string, string[]> = {
          fitness: ["gym", "workout", "bodybuilding", "health", "training"],
          career: ["jobs", "remote work", "linkedin", "hiring", "professional"],
          finance: ["money", "investing", "wealth", "financial", "savings"],
          entrepreneurship: ["startup", "business", "founder", "entrepreneur", "hustle"],
          "personal finance": ["budgeting", "money tips", "investing", "savings", "wealth"],
          "remote work": ["work from home", "digital nomad", "remote jobs", "wfh", "freelance"],
          hr: ["human resources", "recruiting", "hiring", "talent", "workplace"]
        };
        const expansions = nicheExpansions[input.niche.toLowerCase()] ?? [];
        const allTerms = [input.niche, ...(input.keywords ?? []), ...expansions];
        const queryTerms = allTerms.filter((v, i, arr) => arr.indexOf(v) === i);

        const seen = new Set<string>();

        const runSearch = async (query: string) => {
          const res = await fetch(
            `https://${searchHost}/api/v1/search/?q=${encodeURIComponent(query)}`,
            {
              method: "GET",
              headers: {
                "Content-Type": "application/json",
                "x-rapidapi-host": searchHost,
                "x-rapidapi-key": apiKey
              }
            }
          );
          if (!res.ok) {
            const errText = await res.text().catch(() => "");
            throw new Error(`Instagram search API error (${res.status}): ${errText.slice(0, 200)}`);
          }
          const data = (await res.json()) as Record<string, unknown>;
          // This API returns { users: [...], hashtags: [...], places: [...] }
          const raw: Array<Record<string, unknown>> =
            (data as any)?.users ??
            (data as any)?.data?.users ??
            (data as any)?.items ??
            (data as any)?.accounts ??
            (data as any)?.results ??
            [];
          return raw.map((item) => (item.user as Record<string, unknown>) ?? item);
        };

        // Run all terms (capped at 5) regardless of running count, then slice to limit
        for (const term of queryTerms.slice(0, 5)) {
          const users = await runSearch(term);
          for (const u of users) {
            const user = ((u as any).user ?? u) as Record<string, unknown>;
            const username = asOptionalString(user.username ?? user.userName);
            if (!username || seen.has(username)) continue;
            seen.add(username);
            creators.push(
              normalizeCreator(input.platform, input.niche, {
                ...user,
                followers: asOptionalNumber((user.edge_followed_by as any)?.count ?? user.follower_count ?? user.followers),
                displayName: user.full_name ?? user.fullName
              }, `https://www.instagram.com/${username}/`)
            );
          }
        }
        // Trim to requested limit after collecting from all terms
        creators.splice(input.limit);

      } else {
        // Seed URLs provided — fetch stats per profile
        for (const profileUrl of seeds) {
          const url = new URL(baseUrl);
          url.searchParams.set("url", profileUrl);

          const res = await fetch(url.toString(), {
            headers: {
              "Content-Type": "application/json",
              "x-rapidapi-host": rapidApiHost,
              "x-rapidapi-key": apiKey
            }
          });

          if (!res.ok) {
            const text = await res.text().catch(() => "");
            throw new Error(
              `RapidAPI error (${res.status}): ${res.statusText}${text ? ` - ${text}` : ""}`
            );
          }

          const data = (await res.json()) as Record<string, unknown>;
          creators.push(normalizeCreator(input.platform, input.niche, data, profileUrl));
        }
      }
    } else {
      const url = new URL(baseUrl);
      url.searchParams.set("platform", input.platform);
      url.searchParams.set("niche", input.niche);
      url.searchParams.set("limit", String(input.limit));
      if (input.keywords?.length) {
        url.searchParams.set("keywords", input.keywords.join(","));
      }

      const res = await fetch(url.toString(), {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json"
        }
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(
          `Discovery API error (${res.status}): ${res.statusText}${text ? ` - ${text}` : ""}`
        );
      }

      const data = (await res.json()) as {
        creators?: Array<Record<string, unknown>>;
      };

      creators.push(
        ...(data.creators ?? []).map((c) => normalizeCreator(input.platform, input.niche, c))
      );
    }

    return {
      platform: input.platform,
      niche: input.niche,
      requested: input.limit,
      returned: creators.length,
      creators
    };
  }
}

function normalizeCreator(
  platform: Platform,
  niche: string,
  raw: Record<string, unknown>,
  fallbackProfileUrl?: string
): RawCreatorProfile {
  const rawUser = (raw as any).user as Record<string, unknown> | undefined;
  const rawData = (raw as any).data as Record<string, unknown> | undefined;

  const handle = String(
    raw.handle ??
      raw.username ??
      raw.userName ??
      raw.user_name ??
      rawUser?.["username"] ??
      rawData?.["username"] ??
      raw.id ??
      ""
  ).trim();

  const followers =
    asOptionalNumber(raw.followers ?? raw.followerCount ?? raw.followers_count ?? raw.follower_count) ??
    asOptionalNumber((raw.user as any)?.followers ?? (raw.user as any)?.follower_count) ??
    asOptionalNumber((raw.data as any)?.followers);

  const avgLikes = asOptionalNumber(raw.avgLikes ?? raw.average_likes ?? raw.avg_likes ?? raw.like_count);
  const avgComments = asOptionalNumber(
    raw.avgComments ?? raw.average_comments ?? raw.avg_comments ?? raw.comment_count
  );
  const avgViews = asOptionalNumber(raw.avgViews ?? raw.average_views ?? raw.avg_views);

  // Many Instagram APIs do not expose true "monthly reach"; we treat avgViews as a proxy if provided.
  const monthlyReach =
    asOptionalNumber(raw.monthlyReach ?? raw.reachMonthly ?? raw.monthly_reach) ??
    (avgViews ? Math.round(avgViews * 12) : undefined);

  return {
    platform,
    handle: handle || "unknown",
    displayName: asOptionalString(raw.displayName ?? raw.name),
    profileUrl: asOptionalString(raw.profileUrl ?? raw.url ?? fallbackProfileUrl),
    email: asOptionalString(raw.email),
    niche,
    followers,
    monthlyReach,
    avgViews,
    avgLikes,
    avgComments,
    source: {
      provider: "external-api",
      query: niche
    }
  };
}

function asOptionalString(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  return s ? s : undefined;
}

function asOptionalNumber(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

async function searchViaApify(
  input: { niche: string; keywords?: string[]; limit: number },
  token: string
) {
  const hashtags = [input.niche, ...(input.keywords ?? [])].slice(0, 5);
  const res = await fetch(
    `https://api.apify.com/v2/acts/apify~instagram-scraper/run-sync-get-dataset-items?token=${token}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        directUrls: hashtags.map(h => `https://www.instagram.com/explore/tags/${encodeURIComponent(h.replace(/^#/, ""))}/`),
        resultsType: "posts",
        resultsLimit: Math.min(input.limit * 3, 50)
      })
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Apify error (${res.status}): ${text.slice(0, 200)}`);
  }

  const posts: Array<Record<string, unknown>> = await res.json();

  // Deduplicate usernames from post results
  const seen = new Set<string>();
  const usernames: string[] = [];
  const postMetrics: Record<string, { avgLikes?: number; avgComments?: number; avgViews?: number }> = {};

  for (const post of posts) {
    if (usernames.length >= input.limit) break;
    const username = String(post.ownerUsername ?? "").trim();
    if (!username || seen.has(username)) continue;
    seen.add(username);
    usernames.push(username);
    postMetrics[username] = {
      avgLikes: asOptionalNumber(post.likesCount),
      avgComments: asOptionalNumber(post.commentsCount),
      avgViews: asOptionalNumber(post.videoViewCount)
    };
  }

  if (usernames.length === 0) {
    return { platform: "instagram", niche: input.niche, requested: input.limit, returned: 0, creators: [] };
  }

  // Enrich with full profile data using the dedicated profile scraper
  const enrichRes = await fetch(
    `https://api.apify.com/v2/acts/apify~instagram-profile-scraper/run-sync-get-dataset-items?token=${token}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usernames })
    }
  );

  const profiles: Array<Record<string, unknown>> = enrichRes.ok ? await enrichRes.json() : [];
  const profileMap: Record<string, Record<string, unknown>> = {};
  for (const p of profiles) {
    const u = String(p.username ?? p.ownerUsername ?? "").trim();
    if (u) profileMap[u] = p;
  }

  const creators: RawCreatorProfile[] = usernames.map(username => {
    const profile = profileMap[username] ?? {};
    const metrics = postMetrics[username] ?? {};
    const followers = asOptionalNumber(
      profile.followersCount ?? profile.followersCount ?? (profile.edge_followed_by as any)?.count
    );
    const avgViews = metrics.avgViews;

    return {
      platform: "instagram" as const,
      handle: username,
      displayName: asOptionalString(String(profile.fullName ?? profile.name ?? "")),
      profileUrl: `https://www.instagram.com/${username}/`,
      email: asOptionalString(String(profile.businessEmail ?? profile.publicEmail ?? profile.externalUrl ?? "")),
      niche: input.niche,
      followers,
      monthlyReach: avgViews ? Math.round(avgViews * 12) : undefined,
      avgViews,
      avgLikes: metrics.avgLikes,
      avgComments: metrics.avgComments,
      source: { provider: "apify", query: input.niche }
    };
  });

  return { platform: "instagram", niche: input.niche, requested: input.limit, returned: creators.length, creators };
}

