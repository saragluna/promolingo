import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { createRequire } from "node:module";
import Module from "node:module";

const require = createRequire(import.meta.url);
const tempDir = mkdtempSync(join(tmpdir(), "promolingo-i18n-"));
process.env.NODE_PATH = join(process.cwd(), "node_modules");
Module._initPaths();

execFileSync(
  process.execPath,
  [
    "./node_modules/typescript/bin/tsc",
    "app/i18n.ts",
    "--outDir",
    tempDir,
    "--module",
    "commonjs",
    "--target",
    "es2020",
    "--jsx",
    "react-jsx",
    "--skipLibCheck",
    "--esModuleInterop"
  ],
  { cwd: process.cwd(), stdio: "pipe" }
);

const { translations } = require(join(tempDir, "i18n.js"));

describe("i18n poster defaults", () => {
  test("defines localized poster defaults for every supported locale", () => {
    Object.entries(translations).forEach(([locale, translation]) => {
      assert.equal(typeof translation.poster.defaults.restaurantName, "string", locale);
      assert.equal(typeof translation.poster.defaults.headline, "string", locale);
      assert.equal(typeof translation.poster.defaults.offer, "string", locale);
      assert.equal(typeof translation.poster.defaults.outputLanguage, "string", locale);
      assert.equal(typeof translation.poster.defaults.creativeDirection, "string", locale);
      assert.notEqual(translation.poster.defaults.restaurantName.trim(), "", locale);
      assert.notEqual(translation.poster.defaults.creativeDirection.trim(), "", locale);
    });
  });

  test("uses localized Chinese poster defaults", () => {
    assert.equal(translations["zh-CN"].poster.defaults.restaurantName, "莲花小馆");
    assert.equal(translations["zh-CN"].poster.defaults.headline, "周末暖心聚餐");
    assert.equal(translations["zh-CN"].poster.defaults.outputLanguage, "中文");
  });

  test("uses user-facing Chinese poster parameter labels", () => {
    assert.equal(translations["zh-CN"].poster.posterHeadline, "主题");
    assert.equal(translations["zh-CN"].poster.uploadImage, "上传图片");
    assert.equal(translations["zh-CN"].poster.options.formats.None, "无");
    assert.equal(translations["zh-CN"].poster.customOption, "自定义...");
  });
});

process.on("exit", () => {
  rmSync(tempDir, { force: true, recursive: true });
});
