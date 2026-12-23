# Obsidian Links for GitHub

Follow Obsidian wikilinks such as `[[Project plan]]` in GitHub Markdown previews and READMEs. The extension runs only in the repository you configure. It uses your GitHub session to read the file list, so private repositories work without an API token.

## Install

Use Node.js 22 or later. No package installation is needed to build the extension.

1. Copy `.env.example` to `.env` and set `OBSIDIAN_GITHUB_REPO` to the GitHub owner and repository name, for example `example/notes`. You can also set the variable in your shell, which takes precedence.
2. Run `npm run build` to generate `extension/manifest.json`.
3. Open `chrome://extensions/`, enable **Developer mode**, choose **Load unpacked**, and select the `extension` folder.
4. Open a Markdown file in the configured repository and select **Preview**. Reload any tabs that were already open.

To change repositories, update the variable, rebuild, reload the extension in Chrome, and refresh the GitHub tab. Git ignores both `.env` and the generated manifest.

## Link examples

| Wikilink | Behavior |
| --- | --- |
| `[[Plan]]` | Prefer a note in the current folder, then look across the repository. |
| `[[Projects/Plan.md]]` | Use a folder path to distinguish notes with the same name. |
| `[[../Plan\|Next month]]` | Follow a relative path and display “Next month”. |
| `[[Slides/talk.pdf\|Slides]]` | Open the PDF on GitHub and display “Slides”. |
| `[[Plan#Schedule]]` or `[[#Schedule]]` | Jump to a heading in another note or the current note. |

Unresolved and ambiguous links remain plain text. The extension skips code and existing links. Block references and links split across HTML elements are unsupported.

GitHub's page structure and internal file finder endpoint (`tree-list`) can change. If a page lacks branch information, the extension checks the repository overview for a matching default branch.

## Test

Run the browser tests with a temporary extension and simulated GitHub responses. They leave your local configuration unchanged.

```sh
npm ci
npx playwright install chromium
npm test
```
