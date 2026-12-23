function noteIndex(paths) {
  const notes = new Map();
  const pdfs = new Map();
  const normalize = value => value.normalize("NFC").toLowerCase();
  const stem = value => value.replace(/\.md$/i, "");

  for (const path of paths) {
    if (!/\.(md|pdf)$/i.test(path)) continue;
    const names = /\.pdf$/i.test(path) ? pdfs : notes;
    const key = normalize(stem(path.split("/").at(-1)));
    if (!names.has(key)) names.set(key, []);
    names.get(key).push(path);
  }

  return (target, current) => {
    if (!target) return current;
    const original = stem(target).normalize("NFC");
    const name = normalize(original);
    const names = /\.pdf$/i.test(target) ? pdfs : notes;
    const candidates = names.get(name.split("/").at(-1)) ?? [];
    const parts = current.split("/").slice(0, -1);
    for (const part of name.split("/")) {
      if (part === "..") {
        if (!parts.length) return null;
        parts.pop();
      } else if (part && part !== ".") parts.push(part);
    }

    const local = normalize(parts.join("/"));
    const absolute = name.replace(/^\//, "");
    const exact = key => candidates.filter(path => normalize(stem(path)) === key);
    const unique = paths => paths.length === 1 ? paths[0] : null;
    if (name.startsWith("/")) return unique(exact(absolute));
    if (/^\.{1,2}\//.test(name)) return unique(exact(local));
    if (name.includes("/") && exact(absolute).length) return unique(exact(absolute));
    if (exact(local).length) return unique(exact(local));

    const matches = candidates.filter(path => {
      const key = normalize(stem(path));
      return key === name || key.endsWith("/" + name);
    });
    return unique(matches) ?? unique(matches.filter(path =>
      ("/" + stem(path).normalize("NFC")).endsWith("/" + original)
    ));
  };
}

function wikilink(raw, page, resolve) {
  const [destination, ...labels] = raw.split("|");
  const [target, ...sections] = destination.trim().split("#");
  const heading = sections.join("#").trim();
  if ((!target && !heading) || heading.startsWith("^")) return;
  const path = resolve(target.trim(), page.path);
  if (!path) return;
  const slug = heading.toLowerCase().replace(/[^\p{L}\p{M}\p{N}_ -]/gu, "").replaceAll(" ", "-");
  const url = page.base + path.split("/").map(encodeURIComponent).join("/");
  return {
    href: url + (slug ? "#" + encodeURIComponent(slug) : ""),
    label: labels.join("|").trim() || destination.trim(),
    path
  };
}
