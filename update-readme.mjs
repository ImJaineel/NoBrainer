// Zero-dependency script: scans every .html file in the repo and rewrites
// the section of README.md between the TOOLS:START / TOOLS:END markers.
import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { execSync } from "node:child_process";

// ---- Config ---------------------------------------------------------------
const OWNER = "ImJaineel";
const REPO = "NoBrainer";
const PAGES_URL = `https://${OWNER.toLowerCase()}.github.io/${REPO}`;
const REPO_URL = `https://github.com/${OWNER}/${REPO}`;
const BRANCH = "main";
const EXCLUDE_FILES = new Set(["index.html"]); // add files you don't want listed
const EXCLUDE_DIRS = new Set([".git", ".github", "node_modules", "scripts"]);
const START = "<!-- TOOLS:START -->";
const END = "<!-- TOOLS:END -->";
// ---------------------------------------------------------------------------

const root = process.cwd();

function walk(dir) {
  let out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (!EXCLUDE_DIRS.has(name)) out = out.concat(walk(full));
    } else if (name.toLowerCase().endsWith(".html") && !EXCLUDE_FILES.has(name)) {
      out.push(full);
    }
  }
  return out;
}

const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
   .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function meta(html, file) {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const desc =
    html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["']/i)?.[1];
  const fallback = file.split("/").pop().replace(/\.html$/i, "").replace(/[-_]/g, " ");
  return {
    title: decode(title || fallback),
    desc: desc ? decode(desc) : "",
  };
}

function lastUpdated(file) {
  try {
    const d = execSync(`git log -1 --format=%cs -- "${file}"`, { cwd: root }).toString().trim();
    if (d) return d;
  } catch {}
  return new Date(statSync(join(root, file)).mtime).toISOString().slice(0, 10);
}

const files = walk(root)
  .map((f) => relative(root, f).split(sep).join("/"))
  .sort((a, b) => a.localeCompare(b));

const rows = files.map((file) => {
  const { title, desc } = meta(readFileSync(join(root, file), "utf8"), file);
  const url = file.split("/").map(encodeURIComponent).join("/");
  return [
    "<tr>",
    `<td><b>${esc(title)}</b></td>`,
    `<td><a href="${PAGES_URL}/${url}">Open</a></td>`,
    `<td><a href="${REPO_URL}/blob/${BRANCH}/${url}"><code>${esc(file)}</code></a></td>`,
    `<td>${esc(desc) || "&mdash;"}</td>`,
    `<td>${lastUpdated(file)}</td>`,
    "</tr>",
  ].join("");
});

// NOTE: an HTML table renders identically on github.com and on the GitHub Pages
// (Jekyll/kramdown) site, unlike Markdown pipe tables. Keep it free of blank lines.
const block = [
  START,
  `<p><em>Auto-generated &mdash; ${files.length} tool${files.length === 1 ? "" : "s"}. Do not edit this section by hand.</em></p>`,
  "",
  "<table>",
  "<thead><tr><th>Tool</th><th>Live</th><th>Source</th><th>Description</th><th>Updated</th></tr></thead>",
  "<tbody>",
  ...rows,
  "</tbody>",
  "</table>",
  "",
  END,
].join("\n");

const readmePath = join(root, "README.md");
let readme = readFileSync(readmePath, "utf8");

if (!readme.includes(START) || !readme.includes(END)) {
  console.error(`README.md is missing the ${START} / ${END} markers.`);
  process.exit(1);
}

const next = readme.replace(new RegExp(`${START}[\\s\\S]*?${END}`), () => block);
if (next !== readme) {
  writeFileSync(readmePath, next);
  console.log(`README updated with ${files.length} tools.`);
} else {
  console.log("README already up to date.");
}
