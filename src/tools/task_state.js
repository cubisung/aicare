// task_state: sổ việc bền trong .aicare/state.json, chống trôi yêu cầu khi làm lâu.

import {
  loadState,
  saveState,
  emptyState,
  nextStepId,
  progressOf
} from "../lib/state.js";
import { tokenize, overlapCount } from "../lib/text.js";

const STEP_STATUSES = ["todo", "doing", "done", "blocked"];
const STATUS_LABEL = { todo: "chưa làm", doing: "đang làm", done: "xong", blocked: "bị chặn" };

function isNumericToken(t) {
  return /^\d[\d.,]*$/.test(t);
}

function criterionCovered(criterion, doneTokens, doneText) {
  const ct = tokenize(criterion);
  if (!ct.length) return { covered: false, ratio: 0, matched_by: [] };
  const nums = ct.filter(isNumericToken);
  const words = ct.filter((t) => !isNumericToken(t));
  const missingNums = nums.filter((n) => !doneTokens.includes(n) && !doneText.includes(n));
  const matchedWords = words.filter((w) => doneTokens.includes(w));
  const ratio = words.length ? matchedWords.length / words.length : 0;
  const covered = missingNums.length === 0 && (words.length === 0 ? nums.length > 0 : ratio >= 0.5);
  return { covered, ratio: Math.round(ratio * 100) / 100, matched_by: matchedWords, missing_numbers: missingNums };
}

export function reviewOf(state) {
  const progress = progressOf(state);
  const warnings = [];
  const next_actions = [];
  const steps = state.steps || [];
  const doneSteps = steps.filter((s) => s.status === "done");
  const doneText = doneSteps.map((s) => `${s.title} ${s.evidence || ""} ${s.note || ""}`).join(" ");
  const doneTokens = tokenize(doneText);

  if (!state.goal) warnings.push("Chưa có mục tiêu. Hãy gọi task_state action=init hoặc set_goal.");
  if (!state.criteria.length) warnings.push("Chưa có điều kiện hoàn thành. Hãy gọi set_criteria để AI biết thế nào là xong.");

  const criteria_status = state.criteria.map((c, i) => {
    const r = criterionCovered(c, doneTokens, doneText);
    return { index: i + 1, criterion: c, covered: r.covered, match_ratio: r.ratio, matched_words: r.matched_by, missing_numbers: r.missing_numbers };
  });

  for (const s of steps) {
    if (s.status === "done" && !(s.evidence && String(s.evidence).trim())) {
      warnings.push(`Bước ${s.id} đã đánh dấu xong nhưng thiếu bằng chứng: "${s.title}".`);
    }
  }
  const doing = steps.filter((s) => s.status === "doing");
  if (doing.length > 1) warnings.push(`Đang có ${doing.length} bước ở trạng thái "đang làm". Nên làm xong một bước rồi mới sang bước khác.`);
  const blocked = steps.filter((s) => s.status === "blocked");
  for (const b of blocked) next_actions.push(`Gỡ bước bị chặn ${b.id}: ${b.title}`);

  // Phát hiện trôi: các bước + mục tiêu có còn nhắc tới yêu cầu gốc không.
  let drift = null;
  if (state.original_request && steps.length > 0) {
    const origTokens = tokenize(state.original_request);
    const currentTokens = tokenize(
      [state.goal, ...steps.map((s) => s.title), ...state.criteria].join(" ")
    );
    if (origTokens.length >= 3) {
      const ratio = overlapCount(origTokens, currentTokens) / origTokens.length;
      drift = { overlap_ratio: Math.round(ratio * 100) / 100, original_keywords: origTokens.length };
      if (ratio < 0.3) {
        warnings.push(
          "Có dấu hiệu trôi: các bước và mục tiêu hiện tại nhắc rất ít tới yêu cầu gốc. Hãy đọc lại original_request và đối chiếu."
        );
      }
    }
  }

  for (const s of steps) {
    if (s.status === "todo" || s.status === "doing") {
      next_actions.push(`${STATUS_LABEL[s.status]} ${s.id}: ${s.title}`);
    }
  }
  for (const c of criteria_status) {
    if (!c.covered) next_actions.push(`Chưa có bằng chứng cho điều kiện: "${c.criterion}"`);
  }
  const allDone = steps.length > 0 && progress.done === steps.length;
  const allCovered = criteria_status.length > 0 && criteria_status.every((c) => c.covered);
  if (allDone && allCovered) next_actions.push("Đã xong các bước và đủ bằng chứng tạm. Chạy self_check trước khi báo xong.");
  if (!steps.length) next_actions.push("Chưa có bước nào. Hãy gọi add_steps để chia việc.");

  return {
    goal: state.goal,
    original_request: state.original_request,
    progress,
    criteria_status,
    remaining_steps: steps.filter((s) => s.status !== "done").map((s) => ({ id: s.id, title: s.title, status: s.status })),
    drift,
    warnings,
    next_actions,
    all_steps_done: allDone,
    all_criteria_covered: allCovered,
    heuristic_note: "Việc 'đã có bằng chứng' được ước lượng theo từ khóa. Hãy tự đọc lại bằng chứng, đừng tin máy móc."
  };
}

function summaryLine(state) {
  const p = progressOf(state);
  return `Mục tiêu: ${state.goal || "(chưa có)"} | Bước: ${p.done}/${p.total} xong${p.doing ? `, ${p.doing} đang làm` : ""}${p.blocked ? `, ${p.blocked} bị chặn` : ""} | Điều kiện hoàn thành: ${state.criteria.length}`;
}

export function taskState(params = {}, ctx = {}) {
  const cwd = ctx.cwd || process.cwd();
  const action = String(params.action || "get");
  let loaded;
  try {
    loaded = loadState(cwd);
  } catch (e) {
    return { ok: false, action, error: e.message, hint: "File .aicare/state.json bị hỏng. Sửa hoặc xóa rồi tạo lại bằng action=init." };
  }
  let state = loaded.state;
  const wrap = (extra = {}) => ({
    ok: true,
    action,
    state_file: ".aicare/state.json",
    existed: loaded.exists,
    summary: summaryLine(state),
    state,
    ...extra
  });

  if (action === "get") {
    return wrap({ review: reviewOf(state) });
  }

  if (action === "init") {
    if (loaded.exists && !params.force) {
      return wrap({
        created: false,
        message: "Sổ việc đã tồn tại. Dùng action=set_goal để đổi mục tiêu, add_steps để thêm bước.",
        review: reviewOf(state)
      });
    }
    const goal = String(params.goal ?? "").trim();
    if (!goal) return { ok: false, action, error: "Thiếu 'goal'. Hãy nói rõ mục tiêu của việc." };
    state = emptyState();
    state.goal = goal;
    state.original_request = String(params.original_request ?? goal).trim();
    if (Array.isArray(params.criteria)) state.criteria = params.criteria.map(String).filter(Boolean);
    if (Array.isArray(params.steps)) {
      for (const s of params.steps) {
        const title = typeof s === "string" ? s : String(s?.title ?? "").trim();
        if (!title) continue;
        state.steps.push({ id: nextStepId(state.steps), title, status: "todo", evidence: "", note: "" });
      }
    }
    saveState(cwd, state);
    return wrap({ created: true, message: "Đã tạo sổ việc.", review: reviewOf(state) });
  }

  if (!loaded.exists) {
    return { ok: false, action, error: "Chưa có sổ việc (.aicare/state.json). Hãy gọi action=init trước." };
  }

  if (action === "set_goal") {
    const goal = String(params.goal ?? "").trim();
    if (!goal) return { ok: false, action, error: "Thiếu 'goal'." };
    state.goal = goal;
    if (typeof params.original_request === "string" && params.original_request.trim()) state.original_request = params.original_request.trim();
    else if (!state.original_request) state.original_request = goal;
    if (Array.isArray(params.criteria)) state.criteria = params.criteria.map(String).filter(Boolean);
    saveState(cwd, state);
    return wrap({ message: "Đã cập nhật mục tiêu.", review: reviewOf(state) });
  }

  if (action === "set_criteria") {
    if (!Array.isArray(params.criteria)) return { ok: false, action, error: "Thiếu mảng 'criteria'." };
    state.criteria = params.criteria.map(String).map((s) => s.trim()).filter(Boolean);
    saveState(cwd, state);
    return wrap({ message: `Đã đặt ${state.criteria.length} điều kiện hoàn thành.`, review: reviewOf(state) });
  }

  if (action === "add_steps") {
    const list = Array.isArray(params.steps) ? params.steps : params.title ? [params.title] : [];
    const added = [];
    for (const s of list) {
      const title = typeof s === "string" ? s : String(s?.title ?? "").trim();
      if (!title) continue;
      const step = { id: nextStepId(state.steps), title, status: "todo", evidence: "", note: "", created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      state.steps.push(step);
      added.push(step);
    }
    if (!added.length) return { ok: false, action, error: "Không có bước nào để thêm. Truyền 'steps' (mảng chuỗi)." };
    saveState(cwd, state);
    return wrap({ added, message: `Đã thêm ${added.length} bước.`, review: reviewOf(state) });
  }

  if (action === "update_step") {
    const id = String(params.id ?? "").trim();
    const step = state.steps.find((s) => s.id === id);
    if (!step) return { ok: false, action, error: `Không tìm thấy bước "${id}".`, step_ids: state.steps.map((s) => s.id) };
    const warnings = [];
    if (params.status !== undefined) {
      if (!STEP_STATUSES.includes(params.status)) return { ok: false, action, error: `Trạng thái phải là một trong: ${STEP_STATUSES.join(", ")}.` };
      step.status = params.status;
      if (params.status === "done" && !(params.evidence ?? step.evidence)) {
        warnings.push("Bước được đánh dấu xong nhưng chưa có bằng chứng. self_check sẽ không chấp nhận.");
      }
    }
    if (params.title !== undefined) step.title = String(params.title).trim();
    if (params.evidence !== undefined) step.evidence = String(params.evidence).trim();
    if (params.note !== undefined) step.note = String(params.note).trim();
    step.updated_at = new Date().toISOString();
    saveState(cwd, state);
    return wrap({ step, warnings, message: `Đã cập nhật bước ${id}.`, review: reviewOf(state) });
  }

  if (action === "add_note") {
    const text = String(params.text ?? params.note ?? "").trim();
    if (!text) return { ok: false, action, error: "Thiếu 'text'." };
    state.notes.push({ text, at: new Date().toISOString() });
    saveState(cwd, state);
    return wrap({ message: "Đã ghi chú." });
  }

  if (action === "review") {
    return wrap({ review: reviewOf(state) });
  }

  return {
    ok: false,
    action,
    error: `Action không hợp lệ: "${action}".`,
    valid_actions: ["init", "get", "set_goal", "set_criteria", "add_steps", "update_step", "add_note", "review"]
  };
}
