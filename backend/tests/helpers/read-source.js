const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '../../..');
const FRONTEND_SRC_ROOT = path.join(REPO_ROOT, 'frontend', 'src');

/**
 * Đọc tệp CSS và thay thế đệ quy các chỉ thị `@import` bằng nội dung tệp con theo đúng thứ tự.
 * Bảo toàn từng byte dấu xuống dòng giữa các tệp con khi ghép nối.
 */
function readCssWithImports(entryPath, visited = new Set()) {
  const absPath = path.resolve(entryPath);
  if (visited.has(absPath)) return '';
  visited.add(absPath);

  const raw = fs.readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n');
  const importLinePattern = /^\s*@import\s+['"]([^'"]+)['"]\s*;\s*$/;
  const hasTrailingNewline = raw.endsWith('\n');
  const lines = hasTrailingNewline ? raw.slice(0, -1).split('\n') : raw.split('\n');

  let hasImport = false;
  const resolved = lines.map((line) => {
    const match = line.match(importLinePattern);
    if (!match) return line;
    hasImport = true;
    const childPath = path.resolve(path.dirname(absPath), match[1]);
    return readCssWithImports(childPath, visited);
  });

  if (!hasImport) return raw;
  return resolved.join('\n');
}

function resolveFrontendImport(fromFile, specifier) {
  let candidate;
  if (specifier.startsWith('./') || specifier.startsWith('../')) {
    candidate = path.resolve(path.dirname(fromFile), specifier);
  } else if (specifier.startsWith('@/')) {
    candidate = path.join(FRONTEND_SRC_ROOT, specifier.slice(2));
  } else {
    return null;
  }

  const candidates = [candidate, `${candidate}.vue`, `${candidate}.js`];
  for (const filePath of candidates) {
    if (
      filePath.startsWith(FRONTEND_SRC_ROOT) &&
      (filePath.endsWith('.vue') || filePath.endsWith('.js')) &&
      fs.existsSync(filePath) &&
      fs.statSync(filePath).isFile()
    ) {
      return filePath;
    }
  }
  return null;
}

/**
 * Đọc tệp `.vue` cha cùng các component con (`.vue`) và composable (`.js`) được import trực tiếp/bắc cầu.
 */
function readVueWithImports(entryPath, visited = new Set()) {
  const absPath = path.resolve(entryPath);
  if (visited.has(absPath) || !fs.existsSync(absPath)) return '';
  visited.add(absPath);

  const content = fs.readFileSync(absPath, 'utf8');
  const parts = [content];

  // Chỉ trích xuất đường dẫn import từ khối script (hoặc toàn bộ nếu là tệp .js)
  let scriptSource = content;
  if (absPath.endsWith('.vue')) {
    const scriptMatches = [...content.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)];
    scriptSource = scriptMatches.map((m) => m[1]).join('\n');
  }

  const importPattern = /\bimport\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  for (const match of scriptSource.matchAll(importPattern)) {
    const targetPath = resolveFrontendImport(absPath, match[1]);
    if (targetPath && !visited.has(targetPath)) {
      const childContent = readVueWithImports(targetPath, visited);
      if (childContent) parts.push(childContent);
    }
  }

  return parts.join('\n');
}

/**
 * Liệt kê toàn bộ tệp `.vue` trong `frontend/src/App.vue` và `frontend/src/components/** /*.vue`.
 */
function listFrontendVueFiles() {
  const results = [];
  const appVue = path.join(FRONTEND_SRC_ROOT, 'App.vue');
  if (fs.existsSync(appVue)) {
    results.push('frontend/src/App.vue');
  }

  const walk = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.vue')) {
        results.push(path.relative(REPO_ROOT, fullPath).replace(/\\/g, '/'));
      }
    }
  };

  const componentsDir = path.join(FRONTEND_SRC_ROOT, 'components');
  if (fs.existsSync(componentsDir)) {
    walk(componentsDir);
  }
  return results;
}

module.exports = {
  readCssWithImports,
  readVueWithImports,
  listFrontendVueFiles,
};
