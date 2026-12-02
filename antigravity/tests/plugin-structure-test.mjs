// Antigravity plugin 結構、frontmatter、工具白名單與相對連結完整性測試。
// 執行：node antigravity/tests/plugin-structure-test.mjs
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const AGY_ROOT = path.resolve(HERE, "..");

let fails = 0;
function check(name, cond, detail = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : `  ${detail}`}`);
  if (!cond) fails++;
}

function parseFrontmatter(content) {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!m) return null;
  const fields = {};
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kv) fields[kv[1]] = kv[2].trim();
  }
  return { fields, body: content.slice(m[0].length) };
}

// 1. plugin.json 檢查
const pluginJsonPath = path.join(AGY_ROOT, "plugin.json");
check("plugin.json 存在於根目錄", existsSync(pluginJsonPath));
const pluginJson = JSON.parse(readFileSync(pluginJsonPath, "utf8"));
const ALLOWED_PLUGIN_KEYS = new Set([
  "name",
  "displayName",
  "version",
  "description",
  "author",
  "homepage",
  "repository",
  "logo",
  "suggestedPrompts",
  "disabled",
]);
const unknownPluginKeys = Object.keys(pluginJson).filter((k) => !ALLOWED_PLUGIN_KEYS.has(k));
check("plugin.json 無未知頂層欄位", unknownPluginKeys.length === 0, unknownPluginKeys.join(", "));
check("plugin.json name 為 kebab-case", /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pluginJson.name || ""), pluginJson.name);
check(
  "plugin.json suggestedPrompts 最多 3 筆",
  Array.isArray(pluginJson.suggestedPrompts) && pluginJson.suggestedPrompts.length <= 3
);

// 2. hooks.json 檢查
const hooksJsonPath = path.join(AGY_ROOT, "hooks.json");
check("hooks.json 存在於 plugin 根目錄", existsSync(hooksJsonPath));
check("無錯誤放置的 hooks/hooks.json", !existsSync(path.join(AGY_ROOT, "hooks", "hooks.json")));
const hooksJson = JSON.parse(readFileSync(hooksJsonPath, "utf8"));
const preToolUse = hooksJson?.["shan-guard"]?.PreToolUse;
check("hooks.json 含 shan-guard.PreToolUse 陣列", Array.isArray(preToolUse) && preToolUse.length === 2);
if (Array.isArray(preToolUse)) {
  for (const group of preToolUse) {
    for (const h of group.hooks || []) {
      const m = (h.command || "").match(/node\s+\.\/(\S+)/);
      check(`hooks.json 參照腳本存在：${h.command}`, Boolean(m) && existsSync(path.join(AGY_ROOT, m[1])));
    }
  }
}

// 3. 12 支 skills 檢查
const EXPECTED_SKILLS = [
  "shan-setup",
  "shan-grill",
  "shan-grill-sa",
  "shan-to-sa",
  "shan-to-docx",
  "shan-to-req",
  "shan-to-sd",
  "shan-to-spec",
  "shan-spec-qa",
  "shan-plan",
  "shan-implement",
  "shan-code-review",
];

const skillsDir = path.join(AGY_ROOT, "skills");
const actualSkills = readdirSync(skillsDir)
  .filter((d) => statSync(path.join(skillsDir, d)).isDirectory())
  .sort();
check(
  "12 支 skill 目錄齊全",
  JSON.stringify(actualSkills) === JSON.stringify([...EXPECTED_SKILLS].sort()),
  `actual=${actualSkills.join(",")}`
);

const FORBIDDEN_SKILL_KEYS = new Set([
  "disable-model-invocation",
  "context",
  "background",
  "argument-hint",
]);
const FORBIDDEN_CLAUDE_PATTERNS = [
  /\$\{CLAUDE_SKILL_DIR\}/,
  /\$\{CLAUDE_PLUGIN_ROOT\}/,
  /\/shan-skills:/,
];

for (const skillName of EXPECTED_SKILLS) {
  const skillDir = path.join(skillsDir, skillName);
  const skillMdPath = path.join(skillDir, "SKILL.md");
  check(`${skillName}/SKILL.md 存在`, existsSync(skillMdPath));
  const raw = readFileSync(skillMdPath, "utf8");
  const parsed = parseFrontmatter(raw);
  check(`${skillName} frontmatter 合法`, Boolean(parsed));
  if (!parsed) continue;

  check(`${skillName} name === 目錄名`, parsed.fields.name === skillName, parsed.fields.name);
  check(`${skillName} description 非空`, Boolean(parsed.fields.description));

  const badKeys = Object.keys(parsed.fields).filter((k) => FORBIDDEN_SKILL_KEYS.has(k));
  check(`${skillName} 無 Claude Code 專用 frontmatter 鍵`, badKeys.length === 0, badKeys.join(", "));

  const claudeHits = FORBIDDEN_CLAUDE_PATTERNS.filter((re) => re.test(raw)).map((re) => re.source);
  check(`${skillName} 無殘留 Claude Code 呼叫語法`, claudeHits.length === 0, claudeHits.join(", "));

  // 檢查 markdown 相對檔案連結
  const linkRe = /\[[^\]]+\]\((\.\.?\/[^)#\s]+(?:#[^)\s]+)?)\)/g;
  let lm;
  while ((lm = linkRe.exec(parsed.body)) !== null) {
    const relTarget = lm[1].split("#")[0];
    const resolved = path.resolve(skillDir, relTarget);
    check(`${skillName} 相對連結存在：${relTarget}`, existsSync(resolved), resolved);
  }
}

// 4. 3 個審查 agents 檢查
const EXPECTED_AGENTS = [
  "shan-review-standards",
  "shan-review-intent",
  "shan-review-coordinator",
];
const WRITE_TOOLS = [
  "write_file",
  "edit_file",
  "write_to_file",
  "replace_file_content",
  "multi_replace_file_content",
];

for (const agentName of EXPECTED_AGENTS) {
  const agentPath = path.join(AGY_ROOT, "agents", `${agentName}.md`);
  check(`agents/${agentName}.md 存在`, existsSync(agentPath));
  const raw = readFileSync(agentPath, "utf8");
  const parsed = parseFrontmatter(raw);
  check(`${agentName} frontmatter 合法`, Boolean(parsed));
  if (!parsed) continue;

  check(`${agentName} name === 檔名`, parsed.fields.name === agentName, parsed.fields.name);
  check(`${agentName} description 非空`, Boolean(parsed.fields.description));
  check(`${agentName} subagent: true`, parsed.fields.subagent === "true");
  check(`${agentName} mainAgent: false`, parsed.fields.mainAgent === "false");
  check(`${agentName} 無 disallowedTools/model/color`, !parsed.fields.disallowedTools && !parsed.fields.model && !parsed.fields.color);
  const toolsStr = parsed.fields.tools || "";
  const hasWriteTool = WRITE_TOOLS.some((t) => toolsStr.includes(t));
  check(`${agentName} tools 唯讀（不含寫入工具）`, Boolean(toolsStr) && !hasWriteTool, toolsStr);
}

// 5. 輔助文件檢查
check("docs/scratch-contract.md 存在", existsSync(path.join(AGY_ROOT, "docs", "scratch-contract.md")));
check("scripts/code-review-workflow.py 存在", existsSync(path.join(AGY_ROOT, "scripts", "code-review-workflow.py")));
check("scripts/docx/md_to_docx.py 存在", existsSync(path.join(AGY_ROOT, "scripts", "docx", "md_to_docx.py")));
check("scripts/docx/docx_dump.py 存在", existsSync(path.join(AGY_ROOT, "scripts", "docx", "docx_dump.py")));
check("README.md 存在", existsSync(path.join(AGY_ROOT, "README.md")));
check("WORKFLOW.md 存在", existsSync(path.join(AGY_ROOT, "WORKFLOW.md")));

console.log(fails === 0 ? "\n全部通過" : `\n失敗 ${fails} 項`);
process.exit(fails === 0 ? 0 : 1);
