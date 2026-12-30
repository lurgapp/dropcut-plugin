import type {
  CreatorIntensity,
  StyleId,
  TimelineOpInput,
  TimelineProject,
} from "@dropcut/timeline-schema";
import { buildCreatorRoughCutOps } from "./creator.js";
import { buildDynamicRoughCutOps, type RoughCutOptions } from "./dynamic.js";
import { buildTravelRoughCutOps } from "./travel.js";

export function buildRoughCutOps(
  project: TimelineProject,
  style: StyleId,
  intensity: CreatorIntensity = "balanced",
  options: RoughCutOptions = {},
): TimelineOpInput[] {
  if (style === "dynamic") {
    return buildDynamicRoughCutOps(project, options);
  }
  if (style === "travel") {
    return buildTravelRoughCutOps(project, options);
  }
  return buildCreatorRoughCutOps(project, intensity, options);
}

export * from "./dynamic.js";
export * from "./travel.js";
export * from "./creator.js";
