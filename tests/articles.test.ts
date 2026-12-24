import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { articlePath, listArticles } from "../lib/articles.ts";

test("all bundled articles can be listed and uploaded", async () => {
  for (const folder of ["knowledge_base", "faq"]) {
    const files = await listArticles(folder);
    assert.ok(files);
    assert.ok(files.includes("returns.md"));
    for (const file of files) {
      assert.equal(
        await articlePath(`/public/${folder}/${file}`),
        path.join(process.cwd(), "public", folder, file),
      );
    }
  }
});

test("only configured folders and exact article paths are accepted", async () => {
  for (const value of [
    null,
    {},
    1,
    "",
    "../",
    "faq/..",
    "other",
    "/faq",
    ["faq"],
  ]) {
    assert.equal(await listArticles(value), null);
    assert.equal(await articlePath(value), null);
  }
  for (const value of [
    "../.env",
    "/public/../.env",
    "/public/faq/../faq/returns.md",
    "/public/faq/missing.md",
    "/public/faq/returns.md\0",
    "/public/faq/%2e%2e%2f.env",
    "/public/faq/..\\.env",
    "/public/faq//returns.md",
    "/public/other/returns.md",
  ]) {
    assert.equal(await articlePath(value), null);
  }
});

test("skip symlinks, directories and non-articles", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "articles-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const faq = path.join(root, "public", "faq");
  await mkdir(path.join(faq, "dir.md"), { recursive: true });
  await writeFile(path.join(faq, "draft.txt"), "draft");
  await symlink(path.join(faq, "draft.txt"), path.join(faq, "alias.md"));
  await symlink(faq, path.join(root, "public", "knowledge_base"), "dir");
  assert.deepEqual(await listArticles("faq", root), []);
  assert.equal(await listArticles("knowledge_base", root), null);
  assert.equal(await articlePath("/public/faq/alias.md", root), null);
});
