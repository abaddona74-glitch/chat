import fs from "node:fs";
import path from "node:path";
import { Router } from "express";

export const devRouter = Router();

// Store feedback in both scratch/ and .agents/dev_requests/
const projectRoot = path.resolve(process.cwd(), "../.."); // from apps/server/dist -> project root, or process.cwd()
const findProjectRoot = () => {
  let curr = process.cwd();
  for (let i = 0; i < 5; i++) {
    if (fs.existsSync(path.join(curr, "apps")) || fs.existsSync(path.join(curr, ".agents"))) {
      return curr;
    }
    const parent = path.dirname(curr);
    if (parent === curr) break;
    curr = parent;
  }
  return process.cwd();
};

devRouter.post("/feedback", async (req, res) => {
  try {
    const { prompt, elements = [], screenshot, files = [], clientInfo = {}, timestamp } = req.body;

    const root = findProjectRoot();
    const scratchDir = path.join(root, "scratch");
    const agentsDir = path.join(root, ".agents", "dev_requests");
    const attachmentsDir = path.join(scratchDir, "dev_attachments");

    fs.mkdirSync(scratchDir, { recursive: true });
    fs.mkdirSync(agentsDir, { recursive: true });
    fs.mkdirSync(attachmentsDir, { recursive: true });

    let screenshotPath: string | null = null;
    if (typeof screenshot === "string" && screenshot.startsWith("data:image/")) {
      const base64Data = screenshot.replace(/^data:image\/\w+;base64,/, "");
      const buf = Buffer.from(base64Data, "base64");
      const sPath1 = path.join(scratchDir, "dev_screenshot.png");
      const sPath2 = path.join(agentsDir, "latest_screenshot.png");
      fs.writeFileSync(sPath1, buf);
      fs.writeFileSync(sPath2, buf);
      screenshotPath = "scratch/dev_screenshot.png";
    }

    const savedFiles: string[] = [];
    if (Array.isArray(files)) {
      for (const file of files) {
        if (file && file.name && file.dataUrl) {
          const cleanName = path.basename(file.name).replace(/[^a-zA-Z0-9._-]/g, "_");
          const fBase64 = file.dataUrl.replace(/^data:[^;]+;base64,/, "");
          const fBuf = Buffer.from(fBase64, "base64");
          const fPath = path.join(attachmentsDir, cleanName);
          fs.writeFileSync(fPath, fBuf);
          savedFiles.push(`scratch/dev_attachments/${cleanName}`);
        }
      }
    }

    const report = {
      timestamp: timestamp || new Date().toISOString(),
      prompt: prompt || "",
      elementCount: elements.length,
      elements,
      screenshot: screenshotPath,
      savedFiles,
      clientInfo
    };

    // Save full JSON
    fs.writeFileSync(path.join(scratchDir, "dev_feedback.json"), JSON.stringify(report, null, 2), "utf-8");
    fs.writeFileSync(path.join(agentsDir, "latest.json"), JSON.stringify(report, null, 2), "utf-8");

    // Save Human & Agent Markdown Prompt
    let md = `# 🛠️ Developer UI Inspector & Prompt Report\n\n`;
    md += `**Vaqt:** ${report.timestamp}\n`;
    if (clientInfo?.appVersion) md += `**App versiyasi:** ${clientInfo.appVersion}\n`;
    md += `\n---\n\n`;
    md += `## 💬 Foydalanuvchi Prompti:\n\n> ${report.prompt || "(Prompt kiritilmagan)"}\n\n`;

    if (elements.length > 0) {
      md += `## 🎯 Tanlangan UI Elementlar (${elements.length} ta):\n\n`;
      elements.forEach((el: any, idx: number) => {
        md += `### #${idx + 1}: \`<${el.tagName?.toLowerCase()}>\`\n`;
        if (el.selector) md += `- **Selector:** \`${el.selector}\`\n`;
        if (el.className) md += `- **Class:** \`${el.className}\`\n`;
        if (el.id) md += `- **ID:** \`${el.id}\`\n`;
        if (el.rect) md += `- **O'lcham:** ${Math.round(el.rect.width)} × ${Math.round(el.rect.height)} px (X: ${Math.round(el.rect.x)}, Y: ${Math.round(el.rect.y)})\n`;
        if (el.text) md += `- **Matn:** "${el.text.slice(0, 100).trim()}"\n`;
        if (el.html) md += `- **HTML:**\n\`\`\`html\n${el.html.slice(0, 300)}\n\`\`\`\n`;
        md += `\n`;
      });
    }

    if (screenshotPath) {
      md += `## 📸 Ekran rasmi (Screenshot):\n`;
      md += `Fayl manzili: \`${screenshotPath}\`\n\n`;
    }

    if (savedFiles.length > 0) {
      md += `## 📎 Biriktirilgan fayllar (${savedFiles.length} ta):\n`;
      savedFiles.forEach((f) => {
        md += `- \`${f}\`\n`;
      });
      md += `\n`;
    }

    fs.writeFileSync(path.join(scratchDir, "DEV_PROMPT.md"), md, "utf-8");
    fs.writeFileSync(path.join(agentsDir, "latest_prompt.md"), md, "utf-8");

    console.log(`[DEV_FEEDBACK] Saved prompt (${report.prompt?.slice(0, 40)}...) with ${elements.length} elements.`);

    return res.json({
      success: true,
      message: "Dev so'rovi muvaffaqiyatli qabul qilindi va scratch/ ga saqlandi!",
      jsonPath: "scratch/dev_feedback.json",
      mdPath: "scratch/DEV_PROMPT.md",
      screenshotPath
    });
  } catch (err: any) {
    console.error("[DEV_FEEDBACK_ERROR]", err);
    return res.status(500).json({ success: false, error: err.message || "Failed to save feedback" });
  }
});
