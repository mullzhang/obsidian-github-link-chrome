const fs = require("node:fs");
const path = require("node:path");

function buildManifest(repo, directory) {
  if (!/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(repo) || /\/\.{1,2}$/.test(repo)) {
    throw new Error("Set OBSIDIAN_GITHUB_REPO to owner/repository in .env or the shell.");
  }
  const url = "https://github.com/" + repo;
  const manifest = {
    manifest_version: 3,
    name: "Obsidian Links for GitHub",
    description: "Open Obsidian wikilinks in Markdown previews on GitHub.",
    version: "0.2.0",
    content_scripts: [
      {
        matches: [url + "/*", url],
        js: ["links.js", "content.js"]
      }
    ]
  };
  fs.writeFileSync(path.join(directory, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
}

if (require.main === module) {
  if (fs.existsSync(".env")) process.loadEnvFile(".env");
  buildManifest(process.env.OBSIDIAN_GITHUB_REPO, "extension");
}

module.exports = { buildManifest };
