import type { MediaAsset, TimelineOpInput, TimelineProject } from "@dropcut/timeline-schema";

export const DEFAULT_WORKER_URL = "http://127.0.0.1:8765";

export function mediaStreamUrl(filePath: string, workerUrl = DEFAULT_WORKER_URL): string {
  return `${workerUrl}/media/file?path=${encodeURIComponent(filePath)}`;
}

export async function inspectWorkerFolder(
  folderPath: string,
  workerUrl = DEFAULT_WORKER_URL,
): Promise<MediaAsset[]> {
  const resp = await fetch(`${workerUrl}/inspect-folder`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ folder_path: folderPath }),
  });
  if (!resp.ok) throw new Error(await resp.text());
  const data = (await resp.json()) as { assets: MediaAsset[] };
  return data.assets;
}

export interface LlmConfig {
  apiBase: string;
  apiKey: string;
  model: string;
}

export async function requestLlmPlan(
  prompt: string,
  project: TimelineProject,
  playheadMs: number,
  selectedClipId: string | null,
  llmConfig: LlmConfig,
  workerUrl = DEFAULT_WORKER_URL,
): Promise<{ summary: string; reason: string; ops: TimelineOpInput[]; provider: string }> {
  const resp = await fetch(`${workerUrl}/ai/plan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt,
      project,
      playhead_ms: playheadMs,
      selected_clip_id: selectedClipId,
      api_base: llmConfig.apiBase || undefined,
      api_key: llmConfig.apiKey || undefined,
      model: llmConfig.model || undefined,
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(errText || `HTTP ${resp.status}`);
  }
  return resp.json();
}
