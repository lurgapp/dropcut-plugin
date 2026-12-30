export type OpErrorCode =
  | "LOCKED_TARGET"
  | "NOT_FOUND"
  | "DUPLICATE_ID"
  | "VALIDATION_FAILED"
  | "INVALID_OP"
  | "HISTORY_EMPTY"
  | "PROPOSAL_NOT_FOUND"
  | "CHECKPOINT_NOT_FOUND";

export class OpEngineError extends Error {
  public readonly code: OpErrorCode;
  public readonly targetId?: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: OpErrorCode,
    message: string,
    targetId?: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "OpEngineError";
    this.code = code;
    this.targetId = targetId;
    this.details = details;
  }
}
