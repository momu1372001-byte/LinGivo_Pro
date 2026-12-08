/**
 * Content validation errors with stable machine-readable codes so callers
 * can distinguish recoverable (skip one entity) from fatal (skip source) issues.
 */

export type ContentErrorCode =
  | 'SCHEMA_VERSION_UNSUPPORTED'
  | 'MISSING_FIELD'
  | 'INVALID_FIELD'
  | 'DUPLICATE_ID'
  | 'MISSING_RELATION'
  | 'UNKNOWN_TYPE'
  | 'PARSE_FAILED'
  | 'SOURCE_UNAVAILABLE';

export class ContentValidationError extends Error {
  readonly code: ContentErrorCode;
  readonly entityRef?: string;
  readonly field?: string;

  constructor(
    code: ContentErrorCode,
    message: string,
    options?: { entityRef?: string; field?: string; cause?: unknown }
  ) {
    super(message);
    // ErrorOptions/cause is only in the ES2022 lib; assign it manually for ES2020 targets.
    if (options?.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
    this.name = 'ContentValidationError';
    this.code = code;
    this.entityRef = options?.entityRef;
    this.field = options?.field;
  }
}

export interface ValidationIssue {
  code: ContentErrorCode;
  message: string;
  entityRef?: string;
  field?: string;
}
