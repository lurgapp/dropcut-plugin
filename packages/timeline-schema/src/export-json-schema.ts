import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { zodToJsonSchema } from "zod-to-json-schema";
import { TimelineOpSchema, TimelineProjectSchema } from "./schema/index.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(__dirname, "../../schema");
mkdirSync(outDir, { recursive: true });

const projectSchema = zodToJsonSchema(TimelineProjectSchema, {
  name: "LurgcutProjectV1",
  $refStrategy: "none",
});
writeFileSync(
  resolve(outDir, "lurgcut.v1.schema.json"),
  `${JSON.stringify(projectSchema, null, 2)}\n`,
  "utf-8",
);

const opsSchema = zodToJsonSchema(TimelineOpSchema, {
  name: "LurgcutTimelineOpV1",
  $refStrategy: "none",
});
writeFileSync(
  resolve(outDir, "timeline-op.v1.schema.json"),
  `${JSON.stringify(opsSchema, null, 2)}\n`,
  "utf-8",
);

console.log(`Exported JSON schemas to ${outDir}`);
