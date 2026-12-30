import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CreatorIntensitySchema,
  MarkerSchema,
  OpModeSchema,
  StyleIdSchema,
  TimelineOpSchema,
} from "@dropcut/timeline-schema";
import { z } from "zod";
import { DropcutToolService } from "./tools.js";

function okJson(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

export function createDropcutMcpServer(service: DropcutToolService): McpServer {
  const server = new McpServer({
    name: "dropcut-studio",
    version: "0.1.0",
  });

  server.tool(
    "inspect_media_bin",
    "Inspect assets in the project media bin (optionally scanning a local folder via media-worker).",
    { folderPath: z.string().optional() },
    async ({ folderPath }) => okJson(await service.inspectMediaBin(folderPath)),
  );

  server.tool(
    "get_project_state",
    "Return current .lurgcut.json timeline state (tracks, clips, markers, locks, checkpoints, proposals).",
    {},
    async () => okJson(service.getProjectState()),
  );

  server.tool(
    "get_transcript",
    "Get word-level transcript and silence intervals for an asset or all assets.",
    { assetId: z.string().optional() },
    async ({ assetId }) => okJson(service.getTranscript(assetId)),
  );

  server.tool(
    "detect_beats",
    "Get detected beats, downbeats, and BPM for an asset or all assets.",
    { assetId: z.string().optional() },
    async ({ assetId }) => okJson(service.detectBeats(assetId)),
  );

  server.tool(
    "find_match_cuts",
    "Find high-scoring Match Cut pairs across project media assets using media-worker.",
    {
      minScore: z.number().min(0).max(1).optional(),
      sourceAssetId: z.string().optional(),
      limit: z.number().int().min(1).max(100).optional(),
    },
    async (args) => okJson(await service.findMatchCuts(args)),
  );

  server.tool(
    "build_rough_cut",
    "Build a rough cut timeline in one of the 3 styles (dynamic, travel, creator).",
    {
      style: StyleIdSchema,
      intensity: CreatorIntensitySchema.optional(),
      targetDurationSec: z.number().positive().optional(),
      mode: OpModeSchema.optional(),
    },
    async (args) => okJson(service.buildRoughCut(args)),
  );

  server.tool(
    "apply_timeline_ops",
    "Apply atomic TimelineOp batch via Op Engine with lockedByUser checks and reason metadata.",
    {
      ops: z.array(TimelineOpSchema).min(1),
      mode: OpModeSchema.default("direct"),
      reason: z.string().min(1),
    },
    async ({ ops, mode, reason }) => okJson(service.applyTimelineOps(ops, mode, reason)),
  );

  server.tool(
    "create_checkpoint",
    "Create a named checkpoint snapshot in the project.",
    { label: z.string().min(1) },
    async ({ label }) => okJson(service.createCheckpoint(label)),
  );

  server.tool(
    "revert_to_checkpoint",
    "Revert the timeline state back to a saved checkpoint id.",
    { id: z.string().min(1) },
    async ({ id }) => okJson(service.revertToCheckpoint(id)),
  );

  server.tool(
    "lock_or_unlock",
    "Lock or unlock tracks or clips for AI editing protection (lockedByUser).",
    { targetIds: z.array(z.string().min(1)).min(1), locked: z.boolean() },
    async ({ targetIds, locked }) => okJson(service.lockOrUnlock(targetIds, locked)),
  );

  server.tool(
    "add_markers",
    "Add chapter, hook, beat, match_cut, or note markers onto the timeline.",
    { markers: z.array(MarkerSchema).min(1) },
    async ({ markers }) => okJson(service.addMarkers(markers)),
  );

  server.tool(
    "export_video",
    "Export the current .lurgcut.json project to MP4 via media-worker FFmpeg pipeline.",
    { preset: z.string().default("youtube_1080p"), outputPath: z.string().min(1) },
    async ({ preset, outputPath }) => okJson(await service.exportVideo(preset, outputPath)),
  );

  return server;
}

export async function runStdioMcpServer(service: DropcutToolService): Promise<void> {
  const server = createDropcutMcpServer(service);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
