export type AuthField = "email" | "password" | "code";

export type AuthErrorMessage =
  | "accountLocked"
  | "captchaFailed"
  | "codeExpired"
  | "codeIncorrect"
  | "codeUsedUp"
  | "emailInvalid"
  | "emailNotAllowed"
  | "emailTaken"
  | "externalAccountExists"
  | "identifierNotFound"
  | "linkClientMismatch"
  | "linkExpired"
  | "linkFailed"
  | "methodUnavailable"
  | "network"
  | "oauthCanceled"
  | "passwordIncorrect"
  | "passwordPwned"
  | "passwordTooLong"
  | "passwordTooShort"
  | "passwordWeak"
  | "required"
  | "signUpsUnavailable"
  | "tooManyRequests"
  | "unknown";

export interface AuthError {
  code: string;
  field: AuthField | null;
  message: AuthErrorMessage;
  clerkMessage: string | null;
}

const messagesByCode: Record<string, AuthErrorMessage> = {
  captcha_invalid: "captchaFailed",
  captcha_missing_token: "captchaFailed",
  captcha_unavailable: "captchaFailed",
  client_mismatch: "linkClientMismatch",
  expired: "linkExpired",
  external_account_exists: "externalAccountExists",
  failed: "linkFailed",
  form_code_incorrect: "codeIncorrect",
  form_identifier_exists: "emailTaken",
  form_identifier_not_found: "identifierNotFound",
  form_param_format_invalid: "emailInvalid",
  form_param_missing: "required",
  form_param_nil: "required",
  form_password_incorrect: "passwordIncorrect",
  form_password_length_too_long: "passwordTooLong",
  form_password_length_too_short: "passwordTooShort",
  form_password_not_strong_enough: "passwordWeak",
  form_password_or_identifier_incorrect: "passwordIncorrect",
  form_password_pwned: "passwordPwned",
  form_password_size_in_bytes_exceeded: "passwordTooLong",
  form_password_validation_failed: "passwordWeak",
  network_error: "network",
  not_allowed_access: "emailNotAllowed",
  oauth_access_denied: "oauthCanceled",
  strategy_for_user_invalid: "methodUnavailable",
  too_many_requests: "tooManyRequests",
  user_locked: "accountLocked",
  user_quota_exceeded: "signUpsUnavailable",
  verification_expired: "codeExpired",
  verification_failed: "codeUsedUp",
};

const fieldsByParam: Record<string, AuthField> = {
  code: "code",
  email_address: "email",
  identifier: "email",
  password: "password",
};

const fieldsByCode: Record<string, AuthField> = {
  form_code_incorrect: "code",
  form_identifier_exists: "email",
  form_identifier_not_found: "email",
  form_password_incorrect: "password",
  form_password_pwned: "password",
  verification_expired: "code",
  verification_failed: "code",
};

interface ErrorDetail {
  code?: unknown;
  longMessage?: unknown;
  message?: unknown;
  meta?: { paramName?: unknown };
}

function readApiDetail(error: unknown): ErrorDetail | null {
  if (typeof error !== "object" || error === null) return null;
  if ("errors" in error && Array.isArray(error.errors) && error.errors[0]) {
    return error.errors[0];
  }
  return null;
}

function readStatus(error: unknown) {
  if (typeof error !== "object" || error === null) return null;
  return "status" in error && typeof error.status === "number"
    ? error.status
    : null;
}

function readText(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function getMessage(code: string, status: number | null): AuthErrorMessage {
  const message = messagesByCode[code];
  if (message) return message;
  return status === 429 ? "tooManyRequests" : "unknown";
}

export function getAuthError(error: unknown): AuthError {
  const apiDetail = readApiDetail(error);
  const detail: ErrorDetail | null =
    apiDetail ?? (typeof error === "object" ? error : null);
  const code = typeof detail?.code === "string" ? detail.code : "unknown";
  const paramName =
    typeof detail?.meta?.paramName === "string" ? detail.meta.paramName : "";
  const field = fieldsByParam[paramName] ?? fieldsByCode[code] ?? null;
  if (code === "form_param_format_invalid" && field === "code") {
    return { code, field, message: "codeIncorrect", clerkMessage: null };
  }
  const message = getMessage(code, readStatus(error));
  const clerkMessage =
    message === "unknown"
      ? (readText(apiDetail?.longMessage) ?? readText(apiDetail?.message))
      : null;
  return { code, field, message, clerkMessage };
}
