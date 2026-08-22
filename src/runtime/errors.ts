export type RuntimeErrorCode =
  | "AI_OUTPUT_INVALID"
  | "ARTIFACT_STALE"
  | "REVISION_MISMATCH"
  | "INVALID_DECISION"
  | "BLOCKED_CHANGE"
  | "EVIDENCE_REQUIRED"
  | "UNSUPPORTED_OPERATION";

export class RuntimeError extends Error {
  readonly code: RuntimeErrorCode;
  readonly details: Readonly<Record<string, unknown>>;

  constructor(code: RuntimeErrorCode, message: string, details: Readonly<Record<string, unknown>> = {}) {
    super(message);
    this.name = "RuntimeError";
    this.code = code;
    this.details = details;
  }
}

/** Error crossing an external provider boundary with an explicit retry policy. */
export class ExternalServiceError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly details: Readonly<Record<string, unknown>>;

  constructor(
    code: string,
    message: string,
    retryable: boolean,
    details: Readonly<Record<string, unknown>> = {},
  ) {
    super(message);
    this.name = "ExternalServiceError";
    this.code = code;
    this.retryable = retryable;
    this.details = details;
  }
}
