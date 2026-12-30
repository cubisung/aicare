// vn_context: kho tri thức Markdown về thói quen, ngữ cảnh người Việt.
// Đọc từ knowledge/vn-context/ (và thư mục thêm qua AICARE_KNOWLEDGE_DIR).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { norm, tokenize, overlapCount, clip } from "../lib/text.js";

export const DEFAULT_KNOWLEDGE_DIR = fileURLToPath(new URL("../../knowledge/vn-context/", import.meta.url));

export function knowledgeDirs(env = process.env) {
  const dirs = [DEFAULT_KNOWLEDGE_DIR];
  if (env.AICARE_KNOWLEDGE_DIR) {
    for (const d of env.AICARE_KNOWLEDGE_DIR.split(path.delimiter)) {
      if (d.trim()) dirs.push(d.trim());
    }
  }
  return dirs;
}

export function loadTopics(env = process.env) {
  const topics = [];
  const seen = new Set();
  for (const dir of knowledgeDirs(env)) {
    let files = [];
    try {
      files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".md")).sort();
    } catch {
      continue;
    }
    for (const f of files) {
      const file = path.join(dir, f);
      let content;
      try {
        content = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
      } catch {
        continue;
      }
      const titleMatch = content.match(/^#\s+(.+)$/m);
      const title = titleMatch ? titleMatch[1].trim() : f.replace(/\.md$/i, "");
      const id = f.replace(/\.md$/i, "").replace(/^\d+[-_]?/, "");
      if (seen.has(id)) continue;
      seen.add(id);
      const body = content.replace(/^#\s+.+$/m, "").trim();
      const summary = (body.split(/\n\s*\n/).find((p) => p.trim() && !p.trim().startsWith("#")) || "").replace(/\s+/g, " ").trim();
      topics.push({ id, title, file, dir, content, body, summary, tokens: tokenize(title + " " + content) });
    }
  }
  return topics;
}

function excerptAround(body, queryTokens, radius = 700) {
  if (!queryTokens.length) return clip(body, 1200);
  const lines = body.split(/\r?\n/);
  let best = -1;
  let bestScore = 0;
  lines.forEach((l, i) => {
    const s = overlapCount(queryTokens, tokenize(l));
    if (s > bestScore) {
      bestScore = s;
      best = i;
    }
  });
  if (best < 0) return clip(body, 1200);
  const start = Math.max(0, best - 4);
  const end = Math.min(lines.length, best + 9);
  return clip(lines.slice(start, end).join("\n"), radius + 300);
}

export function vnContext(params = {}, ctx = {}) {
  const env = ctx.env || process.env;
  const query = String(params.query ?? params.cau_hoi ?? "").trim();
  const topic = String(params.topic ?? params.chu_de ?? "").trim();
  const full = Boolean(params.full);
  const limit = Math.min(Math.max(Number(params.limit) || 3, 1), 10);
  const topics = loadTopics(env);

  if (!topics.length) {
    return {
      found: 0,
      topics: [],
      message: `Chưa có tài liệu trong ${DEFAULT_KNOWLEDGE_DIR}. Hãy thêm file .md (tiếng Việt) vào thư mục đó.`
    };
  }

  const index = topics.map((t) => ({ id: t.id, title: t.title, file: t.file, summary: t.summary }));

  if (topic) {
    const want = norm(topic);
    const hit = topics.find((t) => t.id === topic || norm(t.id) === want || norm(t.title).includes(want) || want.includes(norm(t.id)));
    if (!hit) {
      return { found: 0, index, message: `Không có chủ đề "${topic}". Xem danh sách index.` };
    }
    return {
      found: 1,
      topic: { id: hit.id, title: hit.title, file: hit.file, content: full ? hit.content : clip(hit.body, 4000) },
      index,
      note: "Đây là kho tri thức tham khảo. Hãy hỏi người dùng để xác nhận trước khi giả định."
    };
  }

  if (!query) {
    return {
      found: topics.length,
      mode: "index",
      index,
      message: "Chưa có câu hỏi. Đây là danh sách chủ đề. Gọi lại với query (từ khóa) hoặc topic (mã chủ đề) để đọc nội dung."
    };
  }

  const qNorm = norm(query);
  const qTokens = tokenize(query);
  const scored = topics
    .map((t) => {
      let score = 0;
      const tTitle = norm(t.title);
      for (const tok of qTokens) {
        if (tTitle.includes(tok)) score += 3;
        else if (t.tokens.includes(tok)) score += 1;
      }
      if (qNorm.length >= 4 && norm(t.content).includes(qNorm)) score += 5;
      return { t, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  if (!scored.length) {
    return {
      found: 0,
      mode: "search",
      index,
      message: "Không tìm thấy chủ đề phù hợp. Xem index để chọn, hoặc hỏi người dùng trực tiếp.",
      suggest_questions: [
        "Người dùng làm nghề gì và đang dùng giấy tờ hay phần mềm nào?",
        "Họ dùng điện thoại hay máy tính là chính?",
        "Có bước nào cần tiền mặt, chữ ký giấy hoặc gửi qua Zalo không?"
      ]
    };
  }

  return {
    found: scored.length,
    mode: "search",
    query,
    results: scored.map(({ t, score }) => ({
      id: t.id,
      title: t.title,
      file: t.file,
      score,
      excerpt: excerptAround(t.body, qTokens),
      ...(full ? { content: t.content } : {})
    })),
    index,
    message: "Dùng thông tin này để hỏi đúng thứ cần hỏi. Không tự cho rằng mọi người Việt đều giống nhau; xác nhận với người dùng."
  };
}
