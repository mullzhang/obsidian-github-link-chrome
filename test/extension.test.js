const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { buildManifest } = require("../build");
const { chromium } = require("playwright");

test("rejects missing or overly broad repository settings", () => {
  for (const repo of [undefined, "", "*/*", "example/*", "example/..", "example/notes/path"]) {
    assert.throws(() => buildManifest(repo), /OBSIDIAN_GITHUB_REPO/);
  }
});

test("links rendered Markdown and follows GitHub navigation", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wikilinks-"));
  let context;
  t.after(async () => {
    await context?.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  for (const file of ["content.js", "links.js"]) fs.copyFileSync(path.join("extension", file), path.join(root, file));
  buildManifest("example/notes", root);
  context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    args: ["--disable-extensions-except=" + root, "--load-extension=" + root]
  });
  const page = await context.newPage();

  page.setDefaultTimeout(5000);
  const repo = "https://github.com/example/notes";
  const base = repo + "/blob/topic/test/";
  const oid = "a".repeat(40);
  const pdf = "01_Inbox/slides/example.pdf";
  let requests = 0;
  const data = { payload: { codeViewLayoutRoute: { refInfo: { name: "topic/test", currentOid: oid } } } };
  await context.route("**/*", route => {
    if (route.request().url() === repo + "/tree-list/" + oid) {
      requests++;
      return route.fulfill({ json: { paths: [
        "notes/start.md", "notes/index.md", "other/index.md", "other/Café Notes.md",
        "a/dup.md", "b/dup.md", "photo.png", pdf, "other/example.pdf", "notes/example.pdf.md"
      ] } });
    }
    return route.fulfill({ contentType: "text/html; charset=utf-8", body: `
      <script type="application/json" data-target="react-app.embeddedData">${JSON.stringify(data)}</script>
      <article class="markdown-body">
        <p>[[Café Notes#Part 1|Read]] [[index]] [[other/index.md]] [[#Here]] [[../a/dup]]</p>
        <ul><li>[[${pdf}|原資料PDF（全23ページ）]]</li><li>[[../other/example.pdf]]</li></ul>
        <p>[[missing.pdf]] [[example.pdf]] [[missing]] [[dup]] [[photo.png]] [[#^block]]</p>
        <code>[[index]]</code><pre>[[index]]</pre><a href="/">[[index]]</a>
      </article>` });
  });
  await page.goto(base + "notes/start.md");
  await page.getByText("Read", { exact: true }).waitFor();
  const links = page.locator("article p a");
  assert.deepEqual(await links.evaluateAll(as => as.map(a => decodeURIComponent(a.href))), [
    "other/Café Notes.md#part-1", "notes/index.md", "other/index.md", "notes/start.md#here", "a/dup.md"
  ].map(path => base + path));
  const attachments = page.locator("article li a");
  assert.deepEqual(await attachments.allTextContents(), ["原資料PDF（全23ページ）", "../other/example.pdf"]);
  assert.deepEqual(await attachments.evaluateAll(as => as.map(a => a.href)), [base + pdf, base + "other/example.pdf"]);
  assert.equal(await page.locator("p").last().textContent(), "[[missing.pdf]] [[example.pdf]] [[missing]] [[dup]] [[photo.png]] [[#^block]]");
  assert.equal(await page.locator("article a").count(), 8);
  await page.evaluate(() => {
    history.pushState({}, "", "../other/index.md");
    document.querySelector("article").innerHTML = "<p>[[index|next]]</p>";
  });
  await page.getByText("next", { exact: true }).waitFor();
  assert.equal(await links.evaluate(a => a.href), base + "other/index.md");
  assert.equal(requests, 1);
  await page.goto(repo);
  await page.getByText("Read", { exact: true }).waitFor();
  assert.equal(await page.getByText("#Here", { exact: true }).evaluate(a => a.href), base + "README.md#here");
  await page.goto(repo + "/blob/topic/test/example.txt");
  await page.waitForTimeout(300);
  assert.equal(await links.count(), 0);
  assert.equal(requests, 2);

  const article = repo + "/blob/main/articles/overview.md";
  const names = ["first-note", "second-note"];
  const paths = names.map(name => "concepts/" + name + ".md");
  await page.route(article, route => {
    if (route.request().isNavigationRequest()) {
      return route.fulfill({ contentType: "text/html", body:
        '<article class="markdown-body"><ul><li>[[first-note]]</li><li>[[second-note]]</li></ul></article>' });
    }
    return route.fulfill({ json: { payload: { codeViewBlobRoute: {} } } });
  });
  await page.route(repo, route => {
    return route.fulfill({ json: { payload: { codeViewRepoRoute: { refInfo: { name: "main", currentOid: oid } } } } });
  });
  await page.route(repo + "/tree-list/" + oid, route =>
    route.request().headers()["github-verified-fetch"] === "true"
      ? route.fulfill({ json: { paths } }) : route.fulfill({ status: 403 }));
  await page.goto(article);
  const concepts = page.locator("article li a");
  await concepts.last().waitFor();
  assert.deepEqual(await concepts.evaluateAll(as => as.map(a => a.href)), paths.map(path => repo + "/blob/main/" + path));
});
