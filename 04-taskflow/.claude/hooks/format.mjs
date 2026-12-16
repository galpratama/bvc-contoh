// PostToolUse hook: format file yang baru ditulis/diedit Claude dengan Prettier.
// Input hook datang lewat stdin sebagai JSON; path file ada di tool_input.file_path.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

let raw = "";
for await (const chunk of process.stdin) raw += chunk;

const filePath = JSON.parse(raw || "{}").tool_input?.file_path;
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const prettier = path.join(projectDir, "node_modules", ".bin", "prettier");

if (filePath && existsSync(filePath) && existsSync(prettier)) {
  try {
    // --ignore-unknown: lewati file yang tidak didukung Prettier (mis. .sql, .env)
    execFileSync(prettier, ["--write", "--ignore-unknown", filePath], { cwd: projectDir, stdio: "ignore" });
  } catch {
    // Gagal format (mis. syntax error) jangan sampai memblokir Claude.
  }
}
