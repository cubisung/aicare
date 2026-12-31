import test from "node:test";
import assert from "node:assert/strict";
import { checkCalc } from "../src/tools/check_calc.js";
import { parseVnNumber } from "../src/tools/verify_claim.js";

const st = (expression, stated, more = {}) => checkCalc({ expression, stated, ...more }).status;

test("check_calc: điện mặt trời, dự toán, kết cấu", () => {
  assert.equal(st("50 MWp * 1.400 h", "70.000 MWh"), "verified");
  assert.equal(st("50 MWp × 8.760 h × 16%", "70.080 MWh"), "verified");
  assert.equal(st("70.080 MWh * 1.012 đồng/kWh", "70,92 tỷ đồng"), "verified");
  assert.equal(st("12 m x 5 m x 200 mm", "12 m3"), "verified");
  assert.equal(st("12 m3 * 2,5 tấn/m3", "30 tấn"), "verified");
  assert.equal(st("500 kN / (400 mm * 400 mm)", "3,125 MPa"), "verified");
  assert.equal(st("20 kN/m * (6 m)^2 / 8", "90 kN.m"), "verified");
  assert.equal(st("1,000.5 + 2", "1,002.5", { number_style: "en" }), "verified");
});

test("check_calc: bắt lỗi tính, lỗi đơn vị và lệch 10^n", () => {
  assert.equal(st("50 MWp * 1.400 h", "75.000 MWh"), "contradicted");
  const unit = checkCalc({ expression: "50 MWp * 1.400 h", stated: "70.000 MW" });
  assert.equal(unit.status, "contradicted");
  assert.match(unit.note, /Sai đơn vị/);
  const pow = checkCalc({ expression: "12 m * 5 m * 200 mm", stated: "12.000 m3" });
  assert.match(pow.note, /10\^3/);
  assert.equal(pow.computed, "12 m3");
  assert.equal(st("3 m + 2 m2", "5 m"), "contradicted");
  assert.equal(st("50 MWp * 1.400 h", "70.000"), "unverified");
});

test("check_calc: không hiểu thì nói chưa kiểm được, không đoán", () => {
  for (const e of ["5 xyz * 2", "2 +", "(2 + 3", "1 / 0", "1,200,500 + 1", "process.exit()", "1".repeat(600)]) {
    assert.equal(st(e, "1"), "unverified", e);
  }
  assert.equal(checkCalc({ expression: "2 * 3" }).status, "unverified");
  assert.equal(checkCalc({ expression: "2 * 3 m", unit: "cm" }).computed, "600 cm");
  assert.ok(checkCalc({ expression: "1.400 * 2", stated: "2.800" }).warnings.length > 0);
  assert.throws(() => checkCalc({}));
});

test("parseVnNumber: 0,125 và 0.125 không bị đọc thành 125", () => {
  assert.equal(parseVnNumber("0,125"), 0.125);
  assert.equal(parseVnNumber("0.125"), 0.125);
  assert.equal(parseVnNumber("1.200.000"), 1200000);
});
