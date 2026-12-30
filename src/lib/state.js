// Sổ việc bền: đọc/ghi .aicare/state.json trong thư mục dự án.

import fs from "node:fs";
import path from "node:path";

export const STATE_DIR = ".aicare";
export const STATE_FILE = "state.json";

export function statePath(cwd = process.cwd()) {
  return path.join(cwd, STATE_DIR, STATE_FILE);
}

export function emptyState() {
  const now = new Date().toISOString();
  return {
    version: 1,
    goal: "",
    original_request: "",
    criteria: [],
    steps: [],
    notes: [],
    created_at: now,
    updated_at: now
  };
}

/** @returns {{exists: boolean, state: object, file: string}} */
export function loadState(cwd = process.cwd()) {
  const file = statePath(cwd);
  if (!fs.existsSync(file)) return { exists: false, state: emptyState(), file };
  try {
    const raw = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
    const data = JSON.parse(raw);
    const base = emptyState();
    const state = {
      ...base,
      ...data,
      criteria: Array.isArray(data.criteria) ? data.criteria : [],
      steps: Array.isArray(data.steps) ? data.steps : [],
      notes: Array.isArray(data.notes) ? data.notes : []
    };
    return { exists: true, state, file };
  } catch (e) {
    const err = new Error(`Không đọc được ${STATE_FILE}: ${e.message}`);
    err.code = "STATE_CORRUPT";
    throw err;
  }
}

export function saveState(cwd, state) {
  const file = statePath(cwd);
  state.updated_at = new Date().toISOString();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp-" + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, file);
  return file;
}

export function nextStepId(steps) {
  let max = 0;
  for (const s of steps) {
    const m = /^s(\d+)$/.exec(String(s.id || ""));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return "s" + (max + 1);
}

export function progressOf(state) {
  const steps = state.steps || [];
  const done = steps.filter((s) => s.status === "done").length;
  const doing = steps.filter((s) => s.status === "doing").length;
  const blocked = steps.filter((s) => s.status === "blocked").length;
  const todo = steps.length - done - doing - blocked;
  return {
    total: steps.length,
    done,
    doing,
    blocked,
    todo,
    percent: steps.length ? Math.round((done / steps.length) * 100) : 0
  };
}
