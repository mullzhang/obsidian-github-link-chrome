(() => {
  const repo = new URL(chrome.runtime.getManifest().content_scripts[0].matches[0]).pathname.replace(/\/\*$/, "");
  let cache;
  let revision = 0;

  let pageCache;

  async function githubJSON(path) {
    const response = await fetch(path, {
      headers: { Accept: "application/json", "GitHub-Verified-Fetch": "true" },
      credentials: "same-origin"
    });
    if (!response.ok) throw new Error("GitHub HTTP " + response.status);
    return response.json();
  }

  function refInfo(data) {
    const payload = data?.payload ?? data;
    return payload?.codeViewLayoutRoute?.refInfo ?? payload?.codeViewBlobLayoutRoute?.refInfo
      ?? payload?.codeViewRepoRoute?.refInfo ?? payload?.refInfo;
  }

  async function currentPage(url) {
    const home = url.replace(/\/$/, "") === repo;
    const directory = url.startsWith(repo + "/tree/");
    if (!home && !directory && !(url.startsWith(repo + "/blob/") && /\.md$/i.test(url))) return;
    const file = decodeURIComponent(url.slice((repo + "/blob/").length));
    const valid = ref => ref?.name && (home || file === ref.name || file.startsWith(ref.name + "/"))
      && /^[a-f0-9]{40}$/i.test(ref.currentOid);

    let ref;
    for (const script of document.querySelectorAll('script[type="application/json"][data-target$=".embeddedData"]')) {
      try {
        ref = refInfo(JSON.parse(script.textContent));
      } catch {
        continue;
      }
      if (valid(ref)) break;
    }
    // Signed-in blob responses may contain only codeViewBlobRoute.
    // The repository overview also carries the default branch and its commit.
    if (!valid(ref)) ref = refInfo(await githubJSON(url));
    if (!valid(ref) && !home) ref = refInfo(await githubJSON(repo));
    if (!valid(ref)) throw new Error("Missing GitHub branch or commit information");
    const path = home ? "" : file.slice(ref.name.length + 1);
    return {
      base: repo + "/blob/" + ref.name.split("/").map(encodeURIComponent).join("/") + "/",
      path: home || directory ? (path ? path + "/" : "") + "README.md" : path,
      oid: ref.currentOid
    };
  }

  async function loadIndex(oid) {
    const { paths } = await githubJSON(repo + "/tree-list/" + oid);
    if (!paths?.length) throw new Error("Empty GitHub file list");
    return noteIndex(paths);
  }

  function linkText(node, page, resolve) {
    const fragment = document.createDocumentFragment();
    let offset = 0;
    for (const match of node.data.matchAll(/\[\[([^\[\]\n]+)\]\]/g)) {
      const link = wikilink(match[1], page, resolve);
      if (!link) continue;
      const anchor = document.createElement("a");
      anchor.href = link.href;
      anchor.textContent = link.label;
      anchor.title = link.path;
      fragment.append(node.data.slice(offset, match.index), anchor);
      offset = match.index + match[0].length;
    }
    if (offset) {
      fragment.append(node.data.slice(offset));
      node.replaceWith(fragment);
    }
  }

  async function update() {
    const version = ++revision;
    const url = location.pathname;
    const nodes = [];
    for (const article of document.querySelectorAll("article.markdown-body")) {
      const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.data.includes("[[") && !node.parentElement.closest("a, pre, code, kbd, script, style, textarea, [contenteditable]")) {
          nodes.push(node);
        }
      }
    }
    if (!nodes.length) return;
    if (pageCache?.url !== url) pageCache = { url, info: currentPage(url) };
    const page = await pageCache.info;
    if (!page || version !== revision || location.pathname !== url) return;
    if (cache?.oid !== page.oid) cache = { oid: page.oid, index: loadIndex(page.oid) };
    const pending = cache;
    const resolve = await pending.index.catch(error => {
      if (cache === pending) cache = undefined;
      throw error;
    });
    if (version !== revision || location.pathname !== url) return;
    for (const node of nodes) {
      if (node.isConnected) linkText(node, page, resolve);
    }
  }

  let timer;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => update().catch(error => {
      pageCache = undefined;
      console.warn("Obsidian Links", error.message);
    }), 100);
  }

  new MutationObserver(records => {
    if (records.some(record => record.target.parentElement?.closest("article.markdown-body") ||
      record.target.matches?.("article.markdown-body") ||
      [...record.addedNodes].some(node => node.matches?.("article.markdown-body") ||
        node.querySelector?.("article.markdown-body")))) schedule();
  }).observe(document.body, { subtree: true, childList: true, characterData: true });
  document.addEventListener("turbo:load", schedule);
  window.addEventListener("popstate", schedule);
  schedule();
})();
