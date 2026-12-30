#!/usr/bin/env node
// Điểm vào dòng lệnh của aicare.

import { runCli } from "../src/cli.js";

runCli(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code;
  })
  .catch((e) => {
    process.stderr.write(`aicare lỗi: ${e?.stack || e}\n`);
    process.exitCode = 1;
  });
