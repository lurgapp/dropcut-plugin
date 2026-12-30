import type { MediaAsset, TimelineProject } from "@dropcut/timeline-schema";

export interface MatchCutCandidateDto {
  source_asset_id: string;
  source_keyframe_id: string;
  source_time_ms: number;
  target_asset_id: string;
  target_keyframe_id: string;
  target_time_ms: number;
  score: number;
  breakdown: Record<string, number>;
  alignment: { scale: number; x: number; y: number };
  reason: string;
}

export interface RenderResultDto {
  output_path: string;
  preset_id: string;
  duration_ms: number;
  video_clip_count: number;
  audio_clip_count: number;
  subtitle_file: string | null;
}

export interface MediaWorkerClient {
  inspectFolder(folderPath: string): Promise<MediaAsset[]>;
  analyzeAsset(filePath: string, assetId?: string): Promise<{ asset: MediaAsset; cache_hit: boolean }>;
  findMatchCuts(
    assets: MediaAsset[],
    options?: { minScore?: number; sourceAssetId?: string; limit?: number },
  ): Promise<MatchCutCandidateDto[]>;
  renderProject(
    project: TimelineProject,
    outputPath: string,
    presetId?: string,
  ): Promise<RenderResultDto>;
}

export class HttpMediaWorkerClient implements MediaWorkerClient {
  public readonly baseUrl: string;

  constructor(baseUrl = process.env.DROPCUT_WORKER_URL ?? "http://127.0.0.1:8765") {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  private async postJson<T>(path: string, body: unknown): Promise<T> {
    const resp = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`media-worker ${path} failed (${resp.status}): ${text}`);
    }
    return (await resp.json()) as T;
  }

  public async inspectFolder(folderPath: string): Promise<MediaAsset[]> {
    const res = await this.postJson<{ assets: MediaAsset[] }>("/inspect-folder", {
      folder_path: folderPath,
    });
    return res.assets;
  }

  public async analyzeAsset(
    filePath: string,
    assetId?: string,
  ): Promise<{ asset: MediaAsset; cache_hit: boolean }> {
    return this.postJson("/analyze", { path: filePath, asset_id: assetId });
  }

  public async findMatchCuts(
    assets: MediaAsset[],
    options?: { minScore?: number; sourceAssetId?: string; limit?: number },
  ): Promise<MatchCutCandidateDto[]> {
    const res = await this.postJson<{ candidates: MatchCutCandidateDto[] }>("/match-cuts", {
      assets,
      min_score: options?.minScore ?? 0.65,
      source_asset_id: options?.sourceAssetId,
      limit: options?.limit ?? 10,
    });
    return res.candidates;
  }

  public async renderProject(
    project: TimelineProject,
    outputPath: string,
    presetId = "youtube_1080p",
  ): Promise<RenderResultDto> {
    return this.postJson("/render", {
      project,
      output_path: outputPath,
      preset_id: presetId,
    });
  }
}
