import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  TimelineProjectSchema,
  createEmptyProject,
  type CreateEmptyProjectInput,
  type TimelineProject,
} from "@dropcut/timeline-schema";

export class ProjectStore {
  public readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = resolve(filePath);
  }

  public exists(): boolean {
    return existsSync(this.filePath);
  }

  public init(input: CreateEmptyProjectInput): TimelineProject {
    const project = createEmptyProject(input);
    this.save(project);
    return project;
  }

  public load(): TimelineProject {
    if (!existsSync(this.filePath)) {
      throw new Error(`Project file not found: ${this.filePath}`);
    }
    const raw = readFileSync(this.filePath, "utf-8");
    return TimelineProjectSchema.parse(JSON.parse(raw));
  }

  public save(project: TimelineProject): void {
    const validated = TimelineProjectSchema.parse(project);
    mkdirSync(dirname(this.filePath), { recursive: true });
    writeFileSync(this.filePath, `${JSON.stringify(validated, null, 2)}\n`, "utf-8");
  }
}
