const fs = require("fs");
const path = require("path");
const JavaScriptObfuscator = require("javascript-obfuscator");

const SRC_DIR = ".";
const DIST_DIR = "dist";
const SKIP_DIRS = new Set([".git", ".github", "node_modules", "dist", "scripts"]);

function walk(dir, fileList = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, fileList);
    } else {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

function obfuscateHtml(content) {
  // 1. Strip HTML comments (<!-- ... -->)
  let out = content.replace(/<!--[\s\S]*?-->/g, "");

  // 2. Obfuscate inline <script>...</script> blocks (skip external src= scripts)
  out = out.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
    (match, attrs, code) => {
      if (/\bsrc\s*=/i.test(attrs) || !code.trim()) return match;
      try {
        const result = JavaScriptObfuscator.obfuscate(code, {
          compact: true,
          controlFlowFlattening: false,
          identifierNamesGenerator: "hexadecimal",
          renameGlobals: false, // keeps HTML onclick="" handlers working
          stringArray: true,
          stringArrayEncoding: ["base64"],
          stringArrayThreshold: 0.75,
        });
        return `<script${attrs}>${result.getObfuscatedCode()}</script>`;
      } catch (err) {
        console.warn("Skipping script block due to parse warning:", err.message);
        return match;
      }
    }
  );

  return out;
}

// Rebuild dist/ cleanly
fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.mkdirSync(DIST_DIR, { recursive: true });

const files = walk(SRC_DIR);
let htmlCount = 0;

for (const file of files) {
  const rel = path.relative(SRC_DIR, file);
  const dest = path.join(DIST_DIR, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });

  if (file.toLowerCase().endsWith(".html")) {
    const html = fs.readFileSync(file, "utf8");
    fs.writeFileSync(dest, obfuscateHtml(html), "utf8");
    htmlCount++;
  } else {
    fs.copyFileSync(file, dest);
  }
}

console.log(`Obfuscated ${htmlCount} HTML file(s) into ${DIST_DIR}/`);