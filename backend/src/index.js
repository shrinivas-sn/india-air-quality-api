import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadLocalEnv } from "./env.js";
import { createApp } from "./app.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
loadLocalEnv(repoRoot);

const PORT = Number(process.env.PORT) || 3000;
const { app } = createApp();

app.listen(PORT, () => {
  console.log(`india-air-quality-api listening on http://localhost:${PORT}`);
});
