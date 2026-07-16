import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const tempDir = mkdtempSync(join(tmpdir(), "promolingo-uploaded-images-"));

execFileSync(
  process.execPath,
  [
    "./node_modules/typescript/bin/tsc",
    "app/uploaded-images.ts",
    "--outDir",
    tempDir,
    "--module",
    "commonjs",
    "--target",
    "es2020",
    "--skipLibCheck",
    "--esModuleInterop"
  ],
  { cwd: process.cwd(), stdio: "pipe" }
);

const {
  createUploadedImages,
  getUploadedImageSessionTitle,
  readUploadedImages,
  removeUploadedImageAtIndex
} = require(join(tempDir, "uploaded-images.js"));

describe("uploaded image helpers", () => {
  test("creates metadata for every selected image file", () => {
    assert.deepEqual(
      createUploadedImages([
        { name: "menu-front.png", size: 1400, type: "image/png", lastModified: 10 },
        { name: "menu-back.jpg", size: 2200, type: "image/jpeg", lastModified: 20 }
      ]),
      [
        { name: "menu-front.png", size: 1400, type: "image/png", lastModified: 10 },
        { name: "menu-back.jpg", size: 2200, type: "image/jpeg", lastModified: 20 }
      ]
    );
  });

  test("creates metadata from array-like file lists", () => {
    assert.deepEqual(
      createUploadedImages({
        0: { name: "front.png", size: 100, type: "image/png", lastModified: 1 },
        1: { name: "back.png", size: 200, type: "image/png", lastModified: 2 },
        length: 2
      }),
      [
        { name: "front.png", size: 100, type: "image/png", lastModified: 1 },
        { name: "back.png", size: 200, type: "image/png", lastModified: 2 }
      ]
    );
  });

  test("materializes selected files before the source list is cleared", () => {
    const fileList = {
      0: { name: "selected-menu.png", size: 100, type: "image/png", lastModified: 1 },
      length: 1
    };
    const images = createUploadedImages(fileList);

    fileList.length = 0;
    delete fileList[0];

    assert.deepEqual(images, [
      { name: "selected-menu.png", size: 100, type: "image/png", lastModified: 1 }
    ]);
  });

  test("restores legacy single-file sessions as one uploaded image", () => {
    assert.deepEqual(readUploadedImages(undefined, "old-menu.png"), [
      { name: "old-menu.png", size: 0, type: "", lastModified: 0 }
    ]);
  });

  test("removes one image without changing the remaining images", () => {
    const images = createUploadedImages([
      { name: "front.png", size: 1, type: "image/png", lastModified: 1 },
      { name: "back.png", size: 2, type: "image/png", lastModified: 2 },
      { name: "dessert.png", size: 3, type: "image/png", lastModified: 3 }
    ]);

    assert.deepEqual(removeUploadedImageAtIndex(images, 1).map((image) => image.name), ["front.png", "dessert.png"]);
  });

  test("summarizes multiple uploaded images for session names", () => {
    const images = createUploadedImages([
      { name: "spring-menu-front.png", size: 1, type: "image/png", lastModified: 1 },
      { name: "spring-menu-back.png", size: 2, type: "image/png", lastModified: 2 },
      { name: "spring-menu-dessert.png", size: 3, type: "image/png", lastModified: 3 }
    ]);

    assert.equal(getUploadedImageSessionTitle(images, "Untitled translation"), "spring-menu-front +2");
  });
});

process.on("exit", () => {
  rmSync(tempDir, { force: true, recursive: true });
});
