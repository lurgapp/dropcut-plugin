#!/usr/bin/env node
import { parseArgs } from "node:util";
import type { AspectRatio, CreatorIntensity, StyleId } from "@dropcut/timeline-schema";
import { runStdioMcpServer } from "./mcp-server.js";
import { ProjectStore } from "./project-store.js";
import { DropcutToolService } from "./tools.js";
import { HttpMediaWorkerClient } from "./worker-client.js";

function usage(): void {
  console.log(`Dropcut Studio CLI & MCP Server
Usage:
  dropcut init --project <file.lurgcut.json> --name <name> [--aspect 16:9|9:16|4:5|1:1] [--style dynamic|travel|creator]
  dropcut inspect --project <file.lurgcut.json> [--folder <dir>] [--worker http://127.0.0.1:8765]
  dropcut rough-cut --project <file.lurgcut.json> --style <dynamic|travel|creator> [--intensity calm|balanced|high_retention] [--duration <sec>] [--mode direct|propose]
  dropcut state --project <file.lurgcut.json>
  dropcut export --project <file.lurgcut.json> --out <output.mp4> [--preset youtube_1080p] [--worker http://127.0.0.1:8765]
  dropcut mcp --project <file.lurgcut.json> [--worker http://127.0.0.1:8765]
`);
}

async function main(): Promise<void> {
  const command = process.argv[2];
  if (!command || command === "--help" || command === "-h") {
    usage();
    return;
  }

  const { values } = parseArgs({
    args: process.argv.slice(3),
    options: {
      project: { type: "string", default: "project.lurgcut.json" },
      worker: { type: "string", default: process.env.DROPCUT_WORKER_URL ?? "http://127.0.0.1:8765" },
      name: { type: "string", default: "Untitled Dropcut Project" },
      aspect: { type: "string", default: "16:9" },
      style: { type: "string", default: "dynamic" },
      intensity: { type: "string", default: "balanced" },
      duration: { type: "string" },
      mode: { type: "string", default: "direct" },
      folder: { type: "string" },
      out: { type: "string" },
      preset: { type: "string", default: "youtube_1080p" },
    },
  });

  const store = new ProjectStore(values.project!);
  const worker = new HttpMediaWorkerClient(values.worker);
  const service = new DropcutToolService(store, worker);

  switch (command) {
    case "init": {
      const project = store.init({
        id: `proj_${Date.now().toString(36)}`,
        name: values.name!,
        aspectRatio: values.aspect as AspectRatio,
        activeStyle: values.style as StyleId,
      });
      console.log(JSON.stringify({ created: store.filePath, id: project.projectMeta.id }, null, 2));
      break;
    }
    case "inspect": {
      console.log(JSON.stringify(await service.inspectMediaBin(values.folder), null, 2));
      break;
    }
    case "rough-cut": {
      const res = service.buildRoughCut({
        style: values.style as StyleId,
        intensity: values.intensity as CreatorIntensity,
        targetDurationSec: values.duration ? Number(values.duration) : undefined,
        mode: values.mode as "direct" | "propose",
      });
      console.log(JSON.stringify(res, null, 2));
      break;
    }
    case "state": {
      console.log(JSON.stringify(service.getProjectState(), null, 2));
      break;
    }
    case "export": {
      if (!values.out) throw new Error("--out <output.mp4> is required");
      console.log(JSON.stringify(await service.exportVideo(values.preset!, values.out), null, 2));
      break;
    }
    case "mcp": {
      await runStdioMcpServer(service);
      break;
    }
    default:
      usage();
      process.exitCode = 1;
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
