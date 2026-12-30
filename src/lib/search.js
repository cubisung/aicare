// Gọi web search nếu người dùng đã cấu hình. Không cấu hình thì trả về null (chưa kiểm được).

/**
 * Cấu hình lấy từ biến môi trường:
 *  - AICARE_SEARCH_PROVIDER=brave   + AICARE_SEARCH_KEY
 *  - AICARE_SEARCH_PROVIDER=tavily  + AICARE_SEARCH_KEY
 *  - AICARE_SEARCH_PROVIDER=searxng + AICARE_SEARCH_URL (địa chỉ gốc, ví dụ http://localhost:8080)
 *  - AICARE_SEARCH_URL có chứa {query} (+ tùy chọn AICARE_SEARCH_HEADER, AICARE_SEARCH_KEY)
 */
export function searchConfig(env = process.env) {
  const provider = (env.AICARE_SEARCH_PROVIDER || "").trim().toLowerCase();
  const key = env.AICARE_SEARCH_KEY || "";
  const url = env.AICARE_SEARCH_URL || "";
  const header = env.AICARE_SEARCH_HEADER || "";
  if (provider === "brave" && key) return { provider: "brave", key, url, header };
  if (provider === "tavily" && key) return { provider: "tavily", key, url, header };
  if (provider === "searxng" && url) return { provider: "searxng", key, url, header };
  if (url.includes("{query}")) return { provider: "generic", key, url, header };
  return null;
}

function pickResults(data) {
  const lists = [
    data?.web?.results,
    data?.results,
    data?.items,
    data?.data?.results,
    data?.data,
    data?.organic
  ].filter(Array.isArray);
  for (const list of lists) {
    const mapped = list
      .map((r) => ({
        title: String(r.title || r.name || r.heading || "").slice(0, 200),
        url: String(r.url || r.link || r.href || ""),
        snippet: String(r.description || r.content || r.snippet || r.text || r.body || "").slice(0, 600)
      }))
      .filter((r) => r.url || r.title);
    if (mapped.length) return mapped;
  }
  return [];
}

/**
 * @returns {Promise<{ok: boolean, engine?: string, results?: Array, error?: string}>}
 */
export async function webSearch(query, { env = process.env, fetchImpl = globalThis.fetch, timeoutMs = 8000 } = {}) {
  const cfg = searchConfig(env);
  if (!cfg) return { ok: false, not_configured: true, error: "Chưa cấu hình web search." };
  if (typeof fetchImpl !== "function") return { ok: false, error: "Môi trường không có fetch." };
  const q = String(query || "").slice(0, 300);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let req;
    if (cfg.provider === "brave") {
      const base = cfg.url || "https://api.search.brave.com/res/v1/web/search";
      const u = new URL(base);
      if (!u.searchParams.has("q")) u.searchParams.set("q", q);
      u.searchParams.set("count", "5");
      req = fetchImpl(u, {
        headers: { Accept: "application/json", "X-Subscription-Token": cfg.key },
        signal: ctrl.signal
      });
    } else if (cfg.provider === "tavily") {
      req = fetchImpl(cfg.url || "https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ api_key: cfg.key, query: q, max_results: 5, search_depth: "basic" }),
        signal: ctrl.signal
      });
    } else if (cfg.provider === "searxng") {
      const u = new URL(cfg.url.replace(/\/$/, "") + "/search");
      u.searchParams.set("q", q);
      u.searchParams.set("format", "json");
      req = fetchImpl(u, { headers: { Accept: "application/json" }, signal: ctrl.signal });
    } else {
      const u = cfg.url.replace("{query}", encodeURIComponent(q));
      const headers = { Accept: "application/json" };
      if (cfg.header && cfg.key) headers[cfg.header] = cfg.key;
      req = fetchImpl(u, { headers, signal: ctrl.signal });
    }
    const res = await req;
    if (!res.ok) return { ok: false, engine: cfg.provider, error: `HTTP ${res.status}` };
    const data = await res.json();
    return { ok: true, engine: cfg.provider, results: pickResults(data).slice(0, 5) };
  } catch (e) {
    const msg = e?.name === "AbortError" ? `Hết thời gian ${timeoutMs}ms` : String(e?.message || e);
    return { ok: false, engine: cfg.provider, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

/** Kiểm tra một link có tồn tại không (GET, theo chuyển hướng). */
export async function checkUrl(url, { fetchImpl = globalThis.fetch, timeoutMs = 8000 } = {}) {
  if (typeof fetchImpl !== "function") return { ok: false, error: "Môi trường không có fetch." };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: "GET",
      redirect: "follow",
      headers: { "User-Agent": "aicare/0.1 (+link check)" },
      signal: ctrl.signal
    });
    const status = res.status || 0;
    try {
      await res.body?.cancel?.();
    } catch {
      /* bỏ qua */
    }
    return { ok: status > 0 && status < 400, status, final_url: res.url || url };
  } catch (e) {
    const msg = e?.name === "AbortError" ? `Hết thời gian ${timeoutMs}ms` : String(e?.message || e);
    return { ok: false, error: msg };
  } finally {
    clearTimeout(timer);
  }
}
