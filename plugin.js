// Kino plugin: ShinChaneros (shinchaneros.tv)
// Episodios y películas de Shin Chan y Doraemon en castellano.
// Declared hosts: shinchaneros.tv, play.shinchaneros.tv

const BASE = "https://shinchaneros.tv";
const CACHE_TTL_MS = 15 * 60 * 1000;
const PAGE_SIZE = 30;
const ROW_SIZE = 20;

const SUBTITLE_LABELS = {
  es: "Español",
  en: "Inglés",
  ja: "Japonés",
  hi: "Hindi",
  ta: "Tamil",
  te: "Telugu",
  id: "Indonesio",
  ko: "Coreano",
  zh: "Chino",
};

function log(...args) {
  try {
    kino.log(...args);
  } catch {
    // Ignore logging errors on older release builds
  }
}

function absUrl(path) {
  if (!path || typeof path !== "string") return undefined;
  const trimmed = path.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return encodeURI(trimmed);
  const joined = trimmed.startsWith("/") ? BASE + trimmed : BASE + "/" + trimmed;
  return encodeURI(joined);
}

function normalizeText(value) {
  const lower = String(value || "").toLowerCase();
  const folded = typeof lower.normalize === "function" ? lower.normalize("NFKD") : lower;
  return folded.replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function slugId(prefix, raw) {
  const clean = String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9._~-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return (prefix + "-" + (clean || "item")).slice(0, 128);
}

function unescapeHtmlAttr(raw) {
  return String(raw || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

async function fetchHtml(path) {
  const url = path.startsWith("http") ? path : BASE + path;
  const res = await kino.fetch(url, {
    headers: {
      "Accept-Language": "es-ES,es;q=0.9",
    },
  });
  if (!res.ok) {
    throw kino.error(
      res.status === 404 ? "not_found" : "network",
      "shinchaneros.tv respondió " + res.status
    );
  }
  return res.text();
}

async function readCache(key) {
  try {
    const raw = await kino.storage.get(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function writeCache(key, value) {
  try {
    await kino.storage.set(key, JSON.stringify(value), { ttlMs: CACHE_TTL_MS });
  } catch {
    // Non-fatal if storage is full or unavailable
  }
}

// Reconstruct unescaped Next.js RSC payload text from self.__next_f.push([1,"..."]) chunks.
function extractRscText(html) {
  const marker = 'self.__next_f.push([1,"';
  const chunks = [];
  let pos = 0;
  while (pos < html.length) {
    const start = html.indexOf(marker, pos);
    if (start === -1) break;
    let i = start + marker.length - 1; // points to opening quote
    let j = i + 1;
    let escaped = false;
    while (j < html.length) {
      const ch = html[j];
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        break;
      }
      j++;
    }
    if (j >= html.length) break;
    const rawLiteral = html.slice(i, j + 1);
    try {
      chunks.push(JSON.parse(rawLiteral));
    } catch {
      // Skip malformed chunk
    }
    pos = j + 1;
  }
  return chunks.join("\n");
}

// Extract the first balanced JSON array immediately following `"<keyName>":[` that matches `predicate`.
function extractJsonArray(text, keyName, predicate) {
  const needle = '"' + keyName + '":[';
  let searchFrom = 0;
  while (searchFrom < text.length) {
    const idx = text.indexOf(needle, searchFrom);
    if (idx === -1) return null;
    const arrStart = idx + needle.length - 1;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = arrStart; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
      } else {
        if (ch === '"') {
          inString = true;
        } else if (ch === "[") {
          depth++;
        } else if (ch === "]") {
          depth--;
          if (depth === 0) {
            const slice = text.slice(arrStart, i + 1);
            try {
              const parsed = JSON.parse(slice);
              if (Array.isArray(parsed) && (!predicate || predicate(parsed))) {
                return parsed;
              }
            } catch {
              // Keep searching if this occurrence wasn't valid JSON
            }
            break;
          }
        }
      }
    }
    searchFrom = idx + needle.length;
  }
  return null;
}

// ---- Catalog loaders ----

async function getShinChanSeasons() {
  const cached = await readCache("sc_seasons_v1");
  if (Array.isArray(cached) && cached.length) return cached;

  const html = await fetchHtml("/seasons");
  const seen = new Set();
  const numbers = [];
  const re = /\/seasons\/(\d+)(?:["'/?#\\]|$)/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const n = parseInt(m[1], 10);
    if (n >= 1 && n <= 999 && !seen.has(n)) {
      seen.add(n);
      numbers.push(n);
    }
  }
  numbers.sort((a, b) => a - b);
  if (numbers.length) await writeCache("sc_seasons_v1", numbers);
  return numbers;
}

async function getDoraemonSeasons() {
  const cached = await readCache("do_seasons_v1");
  if (Array.isArray(cached) && cached.length) return cached;

  const html = await fetchHtml("/doraemon/seasons");
  const seen = new Set();
  const years = [];
  const re = /\/doraemon\/seasons\/(\d{4})(?:["'/?#\\]|$)/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const y = parseInt(m[1], 10);
    if (y >= 1970 && y <= 2100 && !seen.has(y)) {
      seen.add(y);
      years.push(y);
    }
  }
  years.sort((a, b) => a - b);
  if (years.length) await writeCache("do_seasons_v1", years);
  return years;
}

async function getShinChanMovies() {
  const cached = await readCache("sc_movies_v1");
  if (Array.isArray(cached) && cached.length) return cached;

  const html = await fetchHtml("/movies");
  const rsc = extractRscText(html);
  const list = extractJsonArray(
    rsc,
    "movies",
    (arr) => arr.length > 0 && arr[0] && typeof arr[0] === "object" && typeof arr[0].slug === "string"
  );
  if (!Array.isArray(list)) return [];

  const movies = list
    .filter((m) => m && typeof m.slug === "string" && typeof m.name === "string")
    .map((m) => ({
      slug: m.slug,
      name: m.name,
      year: m.year ? String(m.year) : undefined,
      poster: absUrl(m.poster || m.thumbnail),
      backdrop: absUrl(m.thumbnail || m.poster),
      overview: typeof m.description === "string" ? m.description.slice(0, 400) : undefined,
      video: typeof m.video === "string" ? m.video : undefined,
    }));

  if (movies.length) await writeCache("sc_movies_v1", movies);
  return movies;
}

async function getDoraemonMovies() {
  const cached = await readCache("do_movies_v1");
  if (Array.isArray(cached) && cached.length) return cached;

  const html = await fetchHtml("/doraemon/movies");
  const rsc = extractRscText(html);
  const list = extractJsonArray(
    rsc,
    "movies",
    (arr) => arr.length > 0 && arr[0] && typeof arr[0] === "object" && typeof arr[0].slug === "string"
  );
  if (!Array.isArray(list)) return [];

  const movies = list
    .filter((m) => m && typeof m.slug === "string" && typeof m.name === "string")
    .map((m) => ({
      slug: m.slug,
      name: m.name,
      year: m.year ? String(m.year) : undefined,
      poster: absUrl(m.poster || m.thumbnail),
      backdrop: absUrl(m.thumbnail || m.poster),
      overview: typeof m.description === "string" ? m.description.slice(0, 400) : undefined,
      lang: typeof m.lang === "string" ? m.lang : "es",
      video: typeof m.video === "string" ? m.video : undefined,
    }));

  if (movies.length) await writeCache("do_movies_v1", movies);
  return movies;
}

// ---- Item builders ----

function shinChanSeriesItem(seasonNumber) {
  const n = seasonNumber || 1;
  return {
    id: "shinchan-s" + n,
    ref: "sc:season:" + n,
    title: n === 1 ? "Shin Chan" : "Shin Chan · Temporada " + n,
    kind: "series",
    year: n === 1 ? "1992" : undefined,
    poster: BASE + "/seasons/season-" + n + ".webp",
    backdrop: BASE + "/shinchaneros.webp",
    overview: "Episodios de Crayon Shin-chan en castellano con subtítulos en varios idiomas.",
    genres: ["anime", "comedia", "infantil"],
    lang: "es",
    badges: ["Castellano"],
  };
}

function doraemonSeriesItem(year) {
  const y = year || 1979;
  return {
    id: "doraemon-s" + y,
    ref: "do:season:" + y,
    title: y === 1979 ? "Doraemon" : "Doraemon · Temporada " + y,
    kind: "series",
    year: String(y),
    poster: BASE + "/doraemon.webp",
    backdrop: BASE + "/doraemon.webp",
    overview: "Episodios clásicos de Doraemon en castellano, temporada " + y + ".",
    genres: ["anime", "comedia", "infantil"],
    lang: "es",
    badges: ["Castellano"],
  };
}

function toShinChanMovieItem(m) {
  return {
    id: slugId("sc-movie", m.slug),
    ref: "sc:movie:" + m.slug,
    title: m.name,
    kind: "movie",
    year: m.year,
    poster: m.poster,
    backdrop: m.backdrop,
    overview: m.overview,
    genres: ["anime", "comedia", "infantil"],
    lang: "es",
    badges: ["Castellano"],
  };
}

function toDoraemonMovieItem(m) {
  const isJa = m.lang === "ja";
  return {
    id: slugId("do-movie", m.slug),
    ref: "do:movie:" + m.slug,
    title: m.name,
    kind: "movie",
    year: m.year,
    poster: m.poster,
    backdrop: m.backdrop,
    overview: m.overview,
    genres: ["anime", "infantil"],
    lang: isJa ? "ja" : "es",
    badges: [isJa ? "VOSE" : "Castellano"],
  };
}

// ---- Kino contract exports ----

export async function home() {
  const rows = [
    {
      id: "series",
      title: "Series",
      genre: "anime",
      items: [shinChanSeriesItem(1), doraemonSeriesItem(1979)],
    },
  ];

  const [scMovies, doMovies, scSeasons] = await Promise.all([
    getShinChanMovies().catch((e) => {
      log("sc movies failed", e && e.message);
      return [];
    }),
    getDoraemonMovies().catch((e) => {
      log("do movies failed", e && e.message);
      return [];
    }),
    getShinChanSeasons().catch((e) => {
      log("sc seasons failed", e && e.message);
      return [];
    }),
  ]);

  if (scMovies.length) {
    rows.push({
      id: "shinchan-movies",
      title: "Películas de Shin Chan",
      ref: "shinchan-movies",
      genre: "anime",
      items: scMovies.slice(0, ROW_SIZE).map(toShinChanMovieItem),
    });
  }

  if (doMovies.length) {
    rows.push({
      id: "doraemon-movies",
      title: "Películas de Doraemon",
      ref: "doraemon-movies",
      genre: "anime",
      items: doMovies.slice(0, ROW_SIZE).map(toDoraemonMovieItem),
    });
  }

  if (scSeasons.length > 1) {
    rows.push({
      id: "shinchan-seasons",
      title: "Temporadas de Shin Chan",
      ref: "shinchan-seasons",
      genre: "anime",
      items: scSeasons.slice(0, ROW_SIZE).map((n) => ({
        ...shinChanSeriesItem(n),
        title: "Temporada " + n,
      })),
    });
  }

  return rows;
}

export async function browse(ref, cursor) {
  await null;
  const page = cursor ? Number(cursor) : 1;
  if (!Number.isInteger(page) || page < 1 || page > 100) {
    throw kino.error("not_found", "página inválida");
  }

  let allItems = null;
  if (ref === "shinchan-movies") {
    allItems = (await getShinChanMovies()).map(toShinChanMovieItem);
  } else if (ref === "doraemon-movies") {
    allItems = (await getDoraemonMovies()).map(toDoraemonMovieItem);
  } else if (ref === "shinchan-seasons") {
    allItems = (await getShinChanSeasons()).map((n) => ({
      ...shinChanSeriesItem(n),
      title: "Temporada " + n,
    }));
  } else if (ref === "doraemon-seasons") {
    allItems = (await getDoraemonSeasons()).map((y) => ({
      ...doraemonSeriesItem(y),
      title: "Temporada " + y,
    }));
  } else {
    throw kino.error("not_found", "sección no encontrada");
  }

  const start = (page - 1) * PAGE_SIZE;
  const slice = allItems.slice(start, start + PAGE_SIZE);
  return {
    items: slice,
    next: start + PAGE_SIZE < allItems.length ? String(page + 1) : undefined,
  };
}

export async function search(query) {
  await null;
  const rawTerms = [query && query.q, query && query.originalTitle]
    .concat(Array.isArray(query && query.altTitles) ? query.altTitles : [])
    .map(normalizeText)
    .filter(Boolean);
  if (!rawTerms.length) return [];

  const [scMovies, doMovies] = await Promise.all([
    getShinChanMovies().catch(() => []),
    getDoraemonMovies().catch(() => []),
  ]);

  const candidates = [
    { item: shinChanSeriesItem(1), hay: "shin chan crayon shinchan serie episodios temporadas" },
    { item: doraemonSeriesItem(1979), hay: "doraemon nobita serie episodios temporadas" },
    ...scMovies.map((m) => ({
      item: toShinChanMovieItem(m),
      hay: normalizeText("shin chan " + m.name + " " + (m.year || "") + " " + (m.overview || "")),
    })),
    ...doMovies.map((m) => ({
      item: toDoraemonMovieItem(m),
      hay: normalizeText("doraemon " + m.name + " " + (m.year || "")),
    })),
  ];

  const matched = [];
  const seen = new Set();
  for (const entry of candidates) {
    if (seen.has(entry.item.id)) continue;
    const hit = rawTerms.some((term) => {
      const words = term.split(" ").filter(Boolean);
      return words.length > 0 && words.every((w) => entry.hay.includes(w));
    });
    if (hit) {
      seen.add(entry.item.id);
      matched.push(entry.item);
    }
  }

  return matched.slice(0, 100);
}

export async function episodes(ref) {
  await null;
  const text = String(ref || "");

  if (text.startsWith("sc:season:")) {
    const seasonNum = parseInt(text.slice("sc:season:".length), 10);
    if (!Number.isInteger(seasonNum) || seasonNum < 1 || seasonNum > 999) {
      throw kino.error("not_found", "temporada de Shin Chan inválida");
    }

    const [html, allSeasons] = await Promise.all([
      fetchHtml("/seasons/" + seasonNum),
      getShinChanSeasons().catch(() => [seasonNum]),
    ]);

    const rsc = extractRscText(html);
    const list = extractJsonArray(
      rsc,
      "episodes",
      (arr) => arr.length > 0 && arr[0] && typeof arr[0] === "object" && typeof arr[0].videoUrl === "string"
    );
    if (!Array.isArray(list) || !list.length) {
      throw kino.error("not_found", "no se encontraron episodios en esta temporada");
    }

    const seasonList = allSeasons.length ? allSeasons : [seasonNum];

    return {
      series: {
        title: "Shin Chan",
        poster: BASE + "/seasons/season-" + seasonNum + ".webp",
        backdrop: BASE + "/shinchaneros.webp",
        overview: "Temporada " + seasonNum + " de Crayon Shin-chan en castellano.",
        genres: ["anime", "comedia", "infantil"],
      },
      seasons: seasonList.slice(0, 50).map((n) => ({
        id: "shinchan-s" + n,
        ref: "sc:season:" + n,
        title: "Temporada " + n,
        number: n,
        current: n === seasonNum,
      })),
      episodes: list.map((ep, idx) => {
        const epNum = Number.isInteger(ep.id) && ep.id > 0 ? ep.id : idx + 1;
        const title = Array.isArray(ep.titles) && ep.titles.length
          ? ep.titles.join(" · ")
          : typeof ep.title === "string" && ep.title
            ? ep.title
            : "Episodio " + epNum;
        return {
          season: seasonNum,
          number: epNum,
          ref: "sc:ep:" + seasonNum + ":" + epNum,
          title,
          still: absUrl(ep.thumbnail),
        };
      }),
    };
  }

  if (text.startsWith("do:season:")) {
    const year = parseInt(text.slice("do:season:".length), 10);
    if (!Number.isInteger(year) || year < 1970 || year > 2100) {
      throw kino.error("not_found", "temporada de Doraemon inválida");
    }

    const [html, allYears] = await Promise.all([
      fetchHtml("/doraemon/seasons/" + year),
      getDoraemonSeasons().catch(() => [year]),
    ]);

    const rsc = extractRscText(html);
    const list = extractJsonArray(
      rsc,
      "episodes",
      (arr) => arr.length > 0 && arr[0] && typeof arr[0] === "object" && typeof arr[0].videoUrl === "string"
    );
    if (!Array.isArray(list) || !list.length) {
      throw kino.error("not_found", "no se encontraron episodios en esta temporada");
    }

    const yearList = allYears.length ? allYears : [year];
    const seasonIndex = Math.max(1, yearList.indexOf(year) + 1);

    return {
      series: {
        title: "Doraemon",
        poster: BASE + "/doraemon.webp",
        backdrop: BASE + "/doraemon.webp",
        overview: "Episodios de Doraemon del año " + year + " en castellano.",
        genres: ["anime", "comedia", "infantil"],
      },
      seasons: yearList.slice(0, 50).map((y, idx) => ({
        id: "doraemon-s" + y,
        ref: "do:season:" + y,
        title: "Temporada " + y,
        number: idx + 1,
        current: y === year,
      })),
      episodes: list.map((ep, idx) => {
        const epNum = Number.isInteger(ep.id) && ep.id > 0 ? ep.id : idx + 1;
        const title = typeof ep.title === "string" && ep.title
          ? ep.title
          : Array.isArray(ep.titles) && ep.titles.length
            ? ep.titles.join(" · ")
            : "Episodio " + epNum;
        return {
          season: seasonIndex,
          number: epNum,
          ref: "do:ep:" + year + ":" + epNum,
          title,
          still: absUrl(ep.thumbnail),
        };
      }),
    };
  }

  throw kino.error("not_found", "referencia de serie desconocida");
}

function extractSubtitlesFromWatchPage(rsc) {
  const tracks = extractJsonArray(
    rsc,
    "tracks",
    (arr) => arr.length > 0 && arr[0] && typeof arr[0] === "object" && typeof arr[0].src === "string"
  );
  if (!Array.isArray(tracks) || !tracks.length) return [];

  const seen = new Set();
  const out = [];
  for (const t of tracks) {
    if (!t || typeof t.src !== "string" || !t.src.startsWith("https://")) continue;
    const url = t.src.trim();
    if (seen.has(url)) continue;
    seen.add(url);
    const lang = typeof t.lang === "string" && t.lang.trim() ? t.lang.trim().toLowerCase() : "es";
    out.push({
      lang,
      label: SUBTITLE_LABELS[lang] || lang.toUpperCase(),
      url,
      format: /\.srt(\?|$)/i.test(url) ? "srt" : "vtt",
    });
    if (out.length >= 30) break;
  }
  return out;
}

export async function resolve(ref) {
  await null;
  const text = String(ref || "");
  let watchPath = null;

  if (text.startsWith("sc:ep:")) {
    const parts = text.split(":");
    const season = parts[2];
    const ep = parts[3];
    if (season && ep) watchPath = "/seasons/" + encodeURIComponent(season) + "/" + encodeURIComponent(ep);
  } else if (text.startsWith("sc:movie:")) {
    const slug = text.slice("sc:movie:".length);
    if (slug) watchPath = "/movies/" + encodeURIComponent(slug);
  } else if (text.startsWith("do:ep:")) {
    const parts = text.split(":");
    const year = parts[2];
    const ep = parts[3];
    if (year && ep) watchPath = "/doraemon/seasons/" + encodeURIComponent(year) + "/" + encodeURIComponent(ep);
  } else if (text.startsWith("do:movie:")) {
    const slug = text.slice("do:movie:".length);
    if (slug) watchPath = "/doraemon/movies/" + encodeURIComponent(slug);
  }

  if (!watchPath) {
    throw kino.error("not_found", "referencia de reproducción inválida");
  }

  const html = await fetchHtml(watchPath);

  // Primary: signed MP4 URL rendered directly inside <video><source src="..."></video>
  const sourceMatch = /<source\s+[^>]*src="([^"]+)"/i.exec(html);
  const rsc = extractRscText(html);
  const subtitles = extractSubtitlesFromWatchPage(rsc);

  if (sourceMatch && sourceMatch[1]) {
    const signedUrl = unescapeHtmlAttr(sourceMatch[1]);
    if (/^https:\/\/play\.shinchaneros\.tv\//i.test(signedUrl)) {
      return {
        url: signedUrl,
        mime: "video/mp4",
        subtitles: subtitles.length ? subtitles : undefined,
        expiresInSeconds: 3600,
      };
    }
  }

  // Fallback: unsigned play.shinchaneros.tv URL from RSC payload with Referer header
  const fallbackMatch = /https:\/\/play\.shinchaneros\.tv\/[^"'\\<\s]+\.mp4/i.exec(rsc);
  if (fallbackMatch && fallbackMatch[0]) {
    return {
      url: encodeURI(fallbackMatch[0]),
      mime: "video/mp4",
      headers: {
        Referer: BASE + "/",
      },
      subtitles: subtitles.length ? subtitles : undefined,
    };
  }

  throw kino.error("not_found", "no se encontró un enlace de video reproducible");
}
