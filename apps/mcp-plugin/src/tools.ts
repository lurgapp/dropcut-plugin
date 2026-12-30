import {
  applyOpsBatch,
  createCheckpoint,
  revertToCheckpoint,
  type CreatorIntensity,
  type Marker,
  type OpMode,
  type StyleId,
  type TimelineOpInput,
} from "@dropcut/timeline-schema";
import { ProjectStore } from "./project-store.js";
import { buildRoughCutOps, type RoughCutOptions } from "./rough-cut/index.js";
import type {
  MatchCutCandidateDto,
  MediaWorkerClient,
  RenderResultDto,
} from "./worker-client.js";

export interface BuildRoughCutInput {
  style: StyleId;
  intensity?: CreatorIntensity;
  targetDurationSec?: number;
  mode?: OpMode;
  options?: RoughCutOptions;
}

export class DropcutToolService {
  constructor(
    public readonly store: ProjectStore,
    public readonly worker: MediaWorkerClient,
  ) {}

  public async inspectMediaBin(folderPath?: string) {
    let project = this.store.load();
    if (folderPath) {
      const discovered = await this.worker.inspectFolder(folderPath);
      const existingHashes = new Set(project.mediaAssets.map((a) => a.contentHash).filter(Boolean));
      const existingPaths = new Set(project.mediaAssets.map((a) => a.path));
      const toAdd: TimelineOpInput[] = discovered
        .filter((a) => !existingPaths.has(a.path) && (!a.contentHash || !existingHashes.has(a.contentHash)))
        .map((asset) => ({ type: "add_asset", asset, reason: `indexed ${asset.id}` }));
      if (toAdd.length > 0) {
        const res = applyOpsBatch(project, toAdd, {
          actor: "ai",
          mode: "direct",
          reason: `inspect_media_bin (${folderPath})`,
          autoCheckpoint: false,
        });
        project = res.project;
        this.store.save(project);
      }
    }
    return {
      count: project.mediaAssets.length,
      assets: project.mediaAssets.map((a) => ({
        id: a.id,
        path: a.path,
        type: a.type,
        durationMs: a.durationMs,
        hasAudio: a.hasAudio,
        creationTime: a.creationTimeOverride ?? a.creationTime,
        transcriptWords: a.analysis.transcript.length,
        silences: a.analysis.silences.length,
        bpm: a.analysis.bpm,
        keyframes: a.analysis.keyframes.length,
      })),
    };
  }

  public getProjectState() {
    const p = this.store.load();
    return {
      schemaVersion: p.schemaVersion,
      projectMeta: p.projectMeta,
      assetCount: p.mediaAssets.length,
      tracks: p.tracks,
      clipCount: p.clips.length,
      clips: p.clips,
      markers: p.markers,
      lockedRanges: p.lockedRanges,
      checkpoints: p.checkpoints.map((c) => ({
        id: c.id,
        label: c.label,
        createdAt: c.createdAt,
        createdBy: c.createdBy,
        opIndex: c.opIndex,
      })),
      pendingProposals: p.pendingProposals.filter((pr) => pr.status === "pending"),
      historyLength: p.opHistory.length,
      historyCursor: p.historyCursor,
    };
  }

  public getTranscript(assetId?: string) {
    const p = this.store.load();
    const assets = assetId
      ? p.mediaAssets.filter((a) => a.id === assetId)
      : p.mediaAssets;
    return assets.map((a) => ({
      assetId: a.id,
      words: a.analysis.transcript,
      silences: a.analysis.silences,
    }));
  }

  public detectBeats(assetId?: string) {
    const p = this.store.load();
    const assets = assetId
      ? p.mediaAssets.filter((a) => a.id === assetId)
      : p.mediaAssets;
    return assets
      .filter((a) => a.analysis.beatsMs.length > 0 || a.analysis.bpm !== undefined)
      .map((a) => ({
        assetId: a.id,
        bpm: a.analysis.bpm,
        beatsMs: a.analysis.beatsMs,
        downbeatsMs: a.analysis.downbeatsMs,
      }));
  }

  public async findMatchCuts(options?: {
    minScore?: number;
    sourceAssetId?: string;
    limit?: number;
  }): Promise<MatchCutCandidateDto[]> {
    const p = this.store.load();
    return this.worker.findMatchCuts(p.mediaAssets, options);
  }

  public buildRoughCut(input: BuildRoughCutInput) {
    const p = this.store.load();
    const ops = buildRoughCutOps(p, input.style, input.intensity ?? "balanced", {
      ...input.options,
      targetDurationSec: input.targetDurationSec ?? input.options?.targetDurationSec,
    });
    if (ops.length === 0) {
      return { appliedOps: 0, mode: input.mode ?? "direct", reason: "No eligible media assets found" };
    }
    const mode: OpMode = input.mode ?? "direct";
    const result = applyOpsBatch(p, ops, {
      actor: "ai",
      mode,
      reason: `build_rough_cut (${input.style})`,
      autoCheckpoint: mode === "direct",
    });
    this.store.save(result.project);
    return {
      appliedOps: ops.length,
      mode: result.mode,
      proposalId: result.proposal?.id,
      previewDiff: result.proposal?.previewDiff,
      clipCount: result.project.clips.length,
      markerCount: result.project.markers.length,
    };
  }

  public applyTimelineOps(ops: TimelineOpInput[], mode: OpMode, reason: string) {
    const p = this.store.load();
    const result = applyOpsBatch(p, ops, {
      actor: "ai",
      mode,
      reason,
      autoCheckpoint: mode === "direct",
    });
    this.store.save(result.project);
    return {
      mode: result.mode,
      recordId: result.record?.id,
      proposalId: result.proposal?.id,
      previewDiff: result.proposal?.previewDiff,
      clipCount: result.project.clips.length,
      markerCount: result.project.markers.length,
    };
  }

  public createCheckpoint(label: string) {
    const p = this.store.load();
    const { project, checkpoint } = createCheckpoint(p, label, "user");
    this.store.save(project);
    return { id: checkpoint.id, label: checkpoint.label, createdAt: checkpoint.createdAt };
  }

  public revertToCheckpoint(checkpointId: string) {
    const p = this.store.load();
    const restored = revertToCheckpoint(p, checkpointId);
    this.store.save(restored);
    return { revertedTo: checkpointId, clipCount: restored.clips.length };
  }

  public lockOrUnlock(targetIds: string[], locked: boolean) {
    const p = this.store.load();
    const ops: TimelineOpInput[] = [];
    for (const id of targetIds) {
      if (p.tracks.some((t) => t.id === id)) {
        ops.push({ type: "set_track_lock", trackId: id, locked, reason: `lock_or_unlock ${id}` });
      } else if (p.clips.some((c) => c.id === id)) {
        ops.push({ type: "set_clip_lock", clipId: id, locked, reason: `lock_or_unlock ${id}` });
      }
    }
    if (ops.length === 0) {
      throw new Error(`No matching tracks or clips found for ids: ${targetIds.join(", ")}`);
    }
    const res = applyOpsBatch(p, ops, {
      actor: "user",
      mode: "direct",
      reason: `lock_or_unlock (${locked ? "lock" : "unlock"})`,
      autoCheckpoint: false,
    });
    this.store.save(res.project);
    return { updatedCount: ops.length, locked };
  }

  public addMarkers(markers: Marker[]) {
    const p = this.store.load();
    const ops: TimelineOpInput[] = markers.map((marker) => ({
      type: "add_marker",
      marker,
      reason: marker.reason ?? `marker: ${marker.label}`,
    }));
    const res = applyOpsBatch(p, ops, {
      actor: "ai",
      mode: "direct",
      reason: `add_markers (${markers.length})`,
      autoCheckpoint: false,
    });
    this.store.save(res.project);
    return { addedCount: markers.length, totalMarkers: res.project.markers.length };
  }

  public async exportVideo(preset: string, outputPath: string): Promise<RenderResultDto> {
    const p = this.store.load();
    return this.worker.renderProject(p, outputPath, preset);
  }
}
