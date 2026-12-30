import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { verifyClaim, checkFacts, parseVnNumber, checkEquations } from "../src/tools/verify_claim.js";

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "aicare-verify-"));
}
const noEnv = {};

test("verify_claim: biên dịch số kiểu Việt Nam đúng", () => {
  assert.equal(parseVnNumber("1.200.000"), 1200000);
  assert.equal(parseVnNumber("1,5"), 1.5);
  assert.equal(parseVnNumber("15%"), 15);
  assert.equal(parseVnNumber("1.234,56"), 1234.56);
  assert.equal(parseVnNumber("1,234.56"), 1234.56);
  assert.equal(parseVnNumber("abc"), null);
});

test("verify_claim: phép tính đúng (tiếng Việt có dấu, đơn vị đồng) là chắc chắn", async () => {
  const r = await verifyClaim({ claim: "Tổng cộng: 1.200.000 + 300.000 = 1.500.000đ" }, { cwd: tmpDir(), env: noEnv });
  assert.equal(r.status, "verified");
  assert.equal(r.status_label, "chắc chắn");
  assert.equal(r.evidence[0].type, "math");
  assert.equal(r.evidence[0].computed, 1500000);
});

test("verify_claim: phép tính sai là mâu thuẫn, có nêu kết quả tính lại", async () => {
  const r = await verifyClaim({ claim: "Tổng cộng: 1.200.000 + 300.000 = 1.600.000 đồng" }, { cwd: tmpDir(), env: noEnv });
  assert.equal(r.status, "contradicted");
  assert.equal(r.status_label, "mâu thuẫn");
  assert.equal(r.evidence[0].computed, 1500000);
  assert.equal(r.evidence[0].stated, 1600000);
  assert.match(r.advice, /KHÔNG được trình bày/);
});

test("verify_claim: nhiều phép tính, một cái sai là mâu thuẫn", () => {
  const eqs = checkEquations("2 x 3 = 6 và 10 / 2 = 6");
  assert.equal(eqs.length, 2);
  assert.equal(eqs[0].ok, true);
  assert.equal(eqs[1].ok, false);
});

test("verify_claim: khẳng định rỗng trả về chưa kiểm được, không bịa", async () => {
  const r = await verifyClaim({ claim: "   " }, { cwd: tmpDir(), env: noEnv });
  assert.equal(r.status, "unverified");
  assert.equal(r.status_label, "chưa kiểm được");
  assert.ok(r.notes.length > 0);
  assert.equal(r.evidence.length, 0);
});

test("verify_claim: đọc file trong thư mục làm việc, khớp nội dung, có trích dẫn dòng", async () => {
  const cwd = tmpDir();
  fs.writeFileSync(path.join(cwd, "data.txt"), "Báo cáo quý 1\nTổng chi phí: 4.000.000 đồng\n");
  const r = await verifyClaim(
    { claim: "Tổng chi phí quý 1 là 4.000.000 đồng", checks: [{ type: "file", path: "data.txt", contains: "Tổng chi phí: 4.000.000" }] },
    { cwd, env: noEnv }
  );
  assert.equal(r.status, "verified");
  const ev = r.evidence.find((e) => e.type === "file");
  assert.equal(ev.source, "data.txt");
  assert.equal(ev.citation, "data.txt:2");
});

test("verify_claim: file không chứa mẫu mong đợi là mâu thuẫn", async () => {
  const cwd = tmpDir();
  fs.writeFileSync(path.join(cwd, "data.txt"), "Tổng chi phí: 4.000.000 đồng\n");
  const r = await verifyClaim(
    { claim: "Tổng chi phí là 5.000.000 đồng", checks: [{ type: "file", path: "data.txt", pattern: "5\\.000\\.000" }] },
    { cwd, env: noEnv }
  );
  assert.equal(r.status, "contradicted");
  assert.ok(r.evidence.some((e) => e.type === "file" && e.status === "contradicted"));
});

test("verify_claim: thiếu file thì là chưa kiểm được, không phải mâu thuẫn", async () => {
  const r = await verifyClaim(
    { claim: "Doanh thu là 9.000.000", checks: [{ type: "file", path: "khong-ton-tai.txt", contains: "9.000.000" }] },
    { cwd: tmpDir(), env: noEnv }
  );
  assert.equal(r.status, "unverified");
  assert.match(r.evidence[0].note, /Không đọc được file/);
});

test("verify_claim: tự quét file trong thư mục làm việc thấy số liệu trùng khớp", async () => {
  const cwd = tmpDir();
  fs.writeFileSync(path.join(cwd, "bao-cao.txt"), "Báo cáo tháng\nDoanh thu tháng 3: 12.500.000 đồng\n");
  const ok = await verifyClaim({ claim: "Doanh thu tháng 3 là 12.500.000 đồng" }, { cwd, env: noEnv });
  assert.equal(ok.status, "verified");
  assert.equal(ok.evidence[0].source, "bao-cao.txt");
  assert.ok(ok.evidence[0].citations[0].startsWith("bao-cao.txt:"));
});

test("verify_claim: số liệu không khớp file nào thì chưa kiểm được (không tự bịa)", async () => {
  const cwd = tmpDir();
  fs.writeFileSync(path.join(cwd, "bao-cao.txt"), "Doanh thu tháng 3: 12.500.000 đồng\n");
  const r = await verifyClaim({ claim: "Doanh thu tháng 3 là 99.000.000 đồng" }, { cwd, env: noEnv });
  assert.equal(r.status, "unverified");
  assert.equal(r.status_label, "chưa kiểm được");
  assert.equal(r.evidence.length, 0);
  assert.ok(r.notes.some((n) => /Không tìm thấy/.test(n)));
});

test("verify_claim: lệnh kiểm đạt (test in ra 'ok 42') là chắc chắn", async () => {
  const r = await verifyClaim(
    { claim: "Kết quả kiểm là 42", checks: [{ type: "command", command: ["node", "-e", "console.log('ok 42')"], expectOutput: "ok 42" }] },
    { cwd: tmpDir(), env: noEnv }
  );
  assert.equal(r.status, "verified");
  const ev = r.evidence.find((e) => e.type === "command");
  assert.equal(ev.exit_code, 0);
  assert.match(ev.output_tail, /ok 42/);
});

test("verify_claim: lệnh kiểm thất bại là mâu thuẫn", async () => {
  const r = await verifyClaim(
    { claim: "Toàn bộ test đều đạt", checks: [{ type: "command", command: ["node", "-e", "process.exit(3)"] }] },
    { cwd: tmpDir(), env: noEnv }
  );
  assert.equal(r.status, "contradicted");
  const ev = r.evidence.find((e) => e.type === "command");
  assert.equal(ev.exit_code, 3);
});

test("verify_claim: link truy cập được là chắc chắn, link 404 là mâu thuẫn", async () => {
  const server = http.createServer((req, res) => {
    if (req.url === "/ok") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end("<h1>ok</h1>");
    } else {
      res.writeHead(404);
      res.end("not found");
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  try {
    const ok = await verifyClaim({ claim: `Tài liệu ở http://127.0.0.1:${port}/ok` }, { cwd: tmpDir(), env: noEnv });
    assert.equal(ok.status, "verified");
    assert.ok(ok.evidence.some((e) => e.type === "url" && e.status === 200));
    const bad = await verifyClaim({ claim: `Tài liệu ở http://127.0.0.1:${port}/missing` }, { cwd: tmpDir(), env: noEnv });
    assert.equal(bad.status, "contradicted");
    assert.ok(bad.evidence.some((e) => e.type === "url" && e.status === 404));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("verify_claim: chưa cấu hình web search thì là chưa kiểm được", async () => {
  const r = await verifyClaim(
    { claim: "Lạm phát năm 2025 là 3,5%", checks: [{ type: "search", query: "lạm phát 2025" }] },
    { cwd: tmpDir(), env: noEnv }
  );
  assert.equal(r.status, "unverified");
  assert.ok(r.evidence.some((e) => e.type === "search" && /Chưa cấu hình web search/.test(e.note)));
});

test("verify_claim: web search có cấu hình, nguồn chứa đủ dữ kiện thì chắc chắn; lệch số thì chưa kiểm được", async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(
      JSON.stringify({
        results: [
          { title: "Lạm phát 2025", url: "https://vidu.test/lam-phat", description: "Lạm phát năm 2025 là 3,5% theo số liệu công bố." }
        ]
      })
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const env = { AICARE_SEARCH_URL: `http://127.0.0.1:${port}/search?q={query}` };
  try {
    const ok = await verifyClaim({ claim: "Lạm phát năm 2025 là 3,5%" }, { cwd: tmpDir(), env });
    assert.equal(ok.status, "verified");
    const ev = ok.evidence.find((e) => e.type === "search");
    assert.equal(ev.url, "https://vidu.test/lam-phat");
    assert.equal(ev.engine, "generic");

    const miss = await verifyClaim({ claim: "Lạm phát năm 2025 là 9,9%" }, { cwd: tmpDir(), env });
    assert.equal(miss.status, "unverified");
    assert.ok(miss.evidence.some((e) => e.type === "search" && e.references && e.references.length === 1));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("verify_claim: tên luật không có nguồn thì chưa kiểm được, không bịa", async () => {
  const r = await verifyClaim({ claim: "Theo Luật Đất đai 2024, giá đất tăng 30%." }, { cwd: tmpDir(), env: noEnv });
  assert.equal(r.status, "unverified");
  assert.ok(r.limitations.length >= 3);
  assert.match(r.advice, /chưa kiểm được/);
});

test("check_facts: kiểm nhiều khẳng định và đếm đúng trạng thái", async () => {
  const r = await checkFacts(
    { claims: ["Tổng 2 + 3 = 5", "Tổng 2 + 3 = 6", "Khẳng định không có gì để kiểm chứng"] },
    { cwd: tmpDir(), env: noEnv }
  );
  assert.equal(r.total, 3);
  assert.deepEqual(r.counts, { verified: 1, unverified: 1, contradicted: 1 });
  assert.equal(r.results[0].status, "verified");
  assert.equal(r.results[1].status, "contradicted");
  assert.equal(r.results[2].status, "unverified");
});

test("check_facts: danh sách rỗng trả về thông báo rõ ràng", async () => {
  const r = await checkFacts({ claims: [] }, { cwd: tmpDir(), env: noEnv });
  assert.equal(r.total, 0);
  assert.match(r.message, /rỗng/);
});
