// YouTube video data extraction and subtitle parsing.
// Core logic for the browser extension — no extension APIs, testable standalone.
//
// Functions marked "page-context" must run in YouTube's main world
// (via Playwright page.evaluate or extension main-world content script).
// They are self-contained — no imports, no closures.

// === Types ===

export interface YouTubeVideoData {
  youtubeId: string;
  title: string;
  channelName: string;
  channelId: string;
  duration: number;
}

export interface YouTubeCaptionTrack {
  baseUrl: string;
  languageCode: string;
  /** "asr" for auto-generated, absent for manual */
  kind?: string;
  name: string;
  vssId: string;
}

/**
 * The language follows the first dot, as in ".ko", "a.ko", and the named track
 * ".ko.FmoQciUtYSc". A translated track's language follows ".t.", as in "a.ko.t.en".
 */
export function getLangCodeFromVssId(vssId: string): string {
  const [sourceVssId, translatedLang] = vssId.split(".t.");
  return translatedLang ?? sourceVssId.split(".")[1] ?? "";
}

// "standard" names regional variants the way YouTube does, such as
// "English (United States)" rather than "American English".
const displayNames = new Intl.DisplayNames(["en"], {
  type: "language",
  languageDisplay: "standard",
});

export function getLangNameFromVssId(vssId: string): string {
  const code = getLangCodeFromVssId(vssId);
  return displayNames.of(code) ?? code;
}

/** An id starting with "a." is auto-generated, and one with ".t.<lang>" is translated. */
export function getTrackSourceFromVssId(
  vssId: string,
): "manual" | "asr" | "translated" {
  return vssId.includes(".t.")
    ? "translated"
    : vssId.startsWith("a.")
      ? "asr"
      : "manual";
}

export function getTrackLabel(track: YouTubeCaptionTrack): string {
  if (getTrackSourceFromVssId(track.vssId) === "translated") {
    return getVssIdLabel(track.vssId);
  }
  return track.name;
}

/** Label a track known only by its id the way YouTube names a listed one. */
export function getVssIdLabel(vssId: string): string {
  const suffix = {
    manual: "",
    asr: " (auto-generated)",
    translated: " (translated)",
  }[getTrackSourceFromVssId(vssId)];
  return `${getLangNameFromVssId(vssId)}${suffix}`;
}

export interface YouTubeExtractionResult {
  video: YouTubeVideoData;
  captionTracks: YouTubeCaptionTrack[];
}

interface Json3Event {
  tStartMs: number;
  dDurationMs: number;
  segs?: { utf8: string; tOffsetMs?: number }[];
}

export interface Json3File {
  events: Json3Event[];
}

export interface CaptionWord {
  text: string;
  begin: number;
  end: number;
}

export interface CaptionCue {
  begin: number;
  end: number;
  text: string;
  words?: CaptionWord[];
}

// === Page-context functions ===
// Self-contained: no imports, no closures. Serialized by page.evaluate().

/**
 * Extract video metadata + caption track list from ytInitialPlayerResponse.
 * Useful for checking subtitle availability quickly (no API call),
 * but the baseUrls are NOT usable for fetching — YouTube requires a POT
 * (Proof of Origin Token) that only the player JS generates at runtime.
 * Use fetchPlayerApi() to get usable baseUrls.
 */
export function extractVideoData(): YouTubeExtractionResult {
  const playerResponse = (
    window as unknown as { ytInitialPlayerResponse?: Record<string, unknown> }
  ).ytInitialPlayerResponse as Record<string, unknown> | undefined;
  if (!playerResponse) {
    throw new Error("ytInitialPlayerResponse not found on page");
  }

  const details = playerResponse.videoDetails as Record<string, unknown>;
  if (!details) {
    throw new Error("videoDetails not found in player response");
  }

  const captions = playerResponse.captions as
    | Record<string, unknown>
    | undefined;
  const tracklistRenderer = captions?.playerCaptionsTracklistRenderer as
    | Record<string, unknown>
    | undefined;
  const rawTracks = (tracklistRenderer?.captionTracks ?? []) as Record<
    string,
    unknown
  >[];

  const captionTracks = rawTracks.map((track) => {
    // name can be { simpleText: "..." } or { runs: [{ text: "..." }] }
    const nameObj = track.name as Record<string, unknown> | undefined;
    let name = String(track.languageCode);
    if (nameObj) {
      if (typeof nameObj.simpleText === "string") {
        name = nameObj.simpleText;
      } else if (Array.isArray(nameObj.runs)) {
        name = (nameObj.runs as { text: string }[]).map((r) => r.text).join("");
      }
    }
    return {
      baseUrl: String(track.baseUrl),
      languageCode: String(track.languageCode),
      kind: track.kind ? String(track.kind) : undefined,
      name,
      vssId: String(track.vssId),
    };
  });

  return {
    video: {
      youtubeId: String(details.videoId),
      title: String(details.title),
      channelName: String(details.author),
      channelId: String(details.channelId),
      duration: Number(details.lengthSeconds),
    },
    captionTracks,
  };
}

/** Fetch json3 subtitle data for a caption track URL. Same-origin on YouTube. */
export async function fetchTrackJson3(baseUrl: string): Promise<Json3File> {
  const url = new URL(baseUrl);
  url.searchParams.set("fmt", "json3");
  const response = await fetch(url.toString());
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Failed to fetch json3: ${response.status} ${text}`);
  }
  const text = await response.text();
  if (!text) {
    throw new Error(
      `Empty response from json3 fetch (status ${response.status})`,
    );
  }
  return JSON.parse(text);
}

/**
 * Fetch video metadata via youtubei/v1/player with mobile client spoofing.
 * Mobile clients don't require SUBS POT, so caption baseUrls work directly.
 * Must run in YouTube page context (same-origin).
 *
 * Client configs synced from yt-dlp (see docs/concepts/youtube-subtitle-fetching.md).
 * Inlined in function body so page.evaluate() serialization works.
 */
export async function fetchPlayerApi(options: {
  youtubeId: string;
  userLangs?: string[];
}): Promise<YouTubeExtractionResult> {
  const { youtubeId, userLangs } = options;
  // Mobile clients that don't require JS player or SUBS POT. Only android_vr is
  // sent; ios is kept as a known-working alternative.
  const clients = {
    // yt-dlp's current default — simplest client, no POT policies at all
    android_vr: {
      clientId: "28",
      userAgent:
        "com.google.android.apps.youtube.vr.oculus/1.71.26 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
      context: {
        clientName: "ANDROID_VR",
        clientVersion: "1.71.26",
        deviceMake: "Oculus",
        deviceModel: "Quest 3",
        androidSdkVersion: 32,
        osName: "Android",
        osVersion: "12L",
      },
    },
    // Proven in ytsub-v4
    ios: {
      clientId: "5",
      userAgent:
        "com.google.ios.youtube/21.02.3 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
      context: {
        clientName: "IOS",
        clientVersion: "21.02.3",
        deviceMake: "Apple",
        deviceModel: "iPhone16,2",
        osName: "iPhone",
        osVersion: "18.3.2.22D82",
      },
    },
  };
  const client = clients.android_vr;

  // Extract visitorData from ytcfg on the page
  const ytcfg = (
    window as unknown as { ytcfg?: { data_?: Record<string, unknown> } }
  ).ytcfg;
  let visitorData: string | undefined;
  if (ytcfg?.data_) {
    const d = ytcfg.data_;
    visitorData =
      (d.VISITOR_DATA as string) ??
      ((
        (d.INNERTUBE_CONTEXT as Record<string, unknown>)?.client as Record<
          string,
          unknown
        >
      )?.visitorData as string);
  }
  if (!visitorData) {
    throw new Error("Could not extract visitorData from ytcfg");
  }

  const response = await fetch("https://www.youtube.com/youtubei/v1/player", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-YouTube-Client-Name": client.clientId,
      "X-YouTube-Client-Version": client.context.clientVersion,
      "X-Goog-Visitor-Id": visitorData,
      Origin: "https://www.youtube.com",
      "User-Agent": client.userAgent,
    },
    body: JSON.stringify({
      videoId: youtubeId,
      context: {
        client: {
          ...client.context,
          userAgent: client.userAgent,
          hl: "en",
          timeZone: "UTC",
          utcOffsetMinutes: 0,
        },
      },
      contentCheckOk: true,
      racyCheckOk: true,
    }),
  });

  if (!response.ok) {
    throw new Error(`Player API returned ${response.status}`);
  }

  const data = (await response.json()) as Record<string, unknown>;

  // Parse response (inlined — page.evaluate can't see external functions)
  // YouTube leaves out videoDetails when it refuses playback, such as with
  // "Sign in to confirm you're not a bot", and gives the reason here instead.
  const details = data.videoDetails as Record<string, unknown>;
  if (!details) {
    const playability = data.playabilityStatus as
      | { status?: string; reason?: string }
      | undefined;
    throw new Error(
      `Player API refused the video: ${playability?.status ?? "no status"}` +
        (playability?.reason ? ` (${playability.reason})` : ""),
    );
  }

  const captions = data.captions as Record<string, unknown> | undefined;
  const tracklistRenderer = captions?.playerCaptionsTracklistRenderer as
    | Record<string, unknown>
    | undefined;
  const rawTracks = (tracklistRenderer?.captionTracks ?? []) as Record<
    string,
    unknown
  >[];

  const captionTracks = rawTracks.map((track) => {
    const nameObj = track.name as Record<string, unknown> | undefined;
    let trackName = String(track.languageCode);
    if (nameObj) {
      if (typeof nameObj.simpleText === "string") {
        trackName = nameObj.simpleText;
      } else if (Array.isArray(nameObj.runs)) {
        trackName = (nameObj.runs as { text: string }[])
          .map((r) => r.text)
          .join("");
      }
    }
    return {
      baseUrl: String(track.baseUrl),
      languageCode: String(track.languageCode),
      kind: track.kind ? String(track.kind) : undefined,
      name: trackName,
      vssId: String(track.vssId),
    };
  });

  // Generate translated virtual tracks for user languages not already covered.
  // Uses the best available source track (manual preferred over ASR).
  if (userLangs && userLangs.length > 0) {
    const coveredLangs = new Set(
      captionTracks.map((t) => t.languageCode.split("-")[0]),
    );
    // Dedupe user langs to base codes, preserving order
    const targetLangs: string[] = [];
    for (const lang of userLangs) {
      const base = lang.split("-")[0];
      if (!targetLangs.includes(base)) {
        targetLangs.push(base);
      }
    }
    // Find best translation source: prefer manual, then ASR
    const source =
      captionTracks.find((t) => !t.kind) ??
      captionTracks.find((t) => t.kind === "asr");
    if (source) {
      for (const tlang of targetLangs) {
        if (coveredLangs.has(tlang)) {
          continue;
        }
        const tUrl = new URL(source.baseUrl);
        tUrl.searchParams.set("tlang", tlang);
        captionTracks.push({
          baseUrl: tUrl.toString(),
          languageCode: tlang,
          kind: "asr",
          name: `${tlang} (auto-translated from ${source.languageCode})`,
          vssId: `${source.vssId}.t.${tlang}`,
        });
        coveredLangs.add(tlang);
      }
    }
  }

  return {
    video: {
      youtubeId: String(details.videoId),
      title: String(details.title),
      channelName: String(details.author),
      channelId: String(details.channelId),
      duration: Number(details.lengthSeconds),
    },
    captionTracks,
  };
}

// === Universal functions ===
// Run anywhere (Node, browser, extension).

/** Parse json3 subtitle data → cue array.
 * Always produces one cue per JSON3 event (event-level).
 * Word-level timing from tOffsetMs is preserved as nested `words` data. */
export function parseJson3(data: Json3File): CaptionCue[] {
  const cues: CaptionCue[] = [];
  for (const event of data.events) {
    if (!event.segs || !event.dDurationMs) {
      continue;
    }
    const eventBegin = event.tStartMs / 1000;
    const eventEnd = (event.tStartMs + event.dDurationMs) / 1000;

    // Event-level: join all segments into one cue
    const text = event.segs
      .map((s) => s.utf8)
      .join("")
      .replace(/\n/g, " ")
      .trim();
    if (!text) {
      continue;
    }

    // Preserve word-level timing as nested data when available
    let words: CaptionWord[] | undefined;
    if (event.segs.some((s) => s.tOffsetMs != null)) {
      words = [];
      for (let si = 0; si < event.segs.length; si++) {
        const seg = event.segs[si];
        const wordText = (seg.utf8 || "").replace(/\n/g, "").trim();
        if (!wordText) {
          continue;
        }
        const begin = (event.tStartMs + (seg.tOffsetMs ?? 0)) / 1000;
        let end = eventEnd;
        for (let sj = si + 1; sj < event.segs.length; sj++) {
          if (event.segs[sj].tOffsetMs != null) {
            end = (event.tStartMs + event.segs[sj].tOffsetMs!) / 1000;
            break;
          }
        }
        words.push({ text: wordText, begin, end });
      }
    }

    cues.push({ begin: eventBegin, end: eventEnd, text, words });
  }
  return cues;
}

/** Pick best track for a language, with prefix fallback (e.g. "en" matches "en-US"). */
export function pickBestTrack(
  tracks: YouTubeCaptionTrack[],
  lang: string,
): YouTubeCaptionTrack | undefined {
  /** Prefer manual (kind absent) over auto-generated (kind: "asr") */
  function bestOfKind(list: YouTubeCaptionTrack[]) {
    return list.find((t) => !t.kind) ?? list.find((t) => t.kind === "asr");
  }
  // Exact match first
  const exact = tracks.filter((t) => t.languageCode === lang);
  if (exact.length > 0) {
    return bestOfKind(exact);
  }
  // Prefix fallback: "en" matches "en-US", "en-GB", etc.
  const base = lang.split("-")[0];
  const prefix = tracks.filter(
    (t) => t.languageCode === base || t.languageCode.startsWith(base + "-"),
  );
  return bestOfKind(prefix);
}
