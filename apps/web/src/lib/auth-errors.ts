export type AuthField =
  | "email"
  | "password"
  | "currentPassword"
  | "newPassword"
  | "code";

export type AuthErrorMessage =
  | "accountLocked"
  | "captchaFailed"
  | "codeExpired"
  | "codeIncorrect"
  | "codeUsedUp"
  | "currentPasswordIncorrect"
  | "emailInvalid"
  | "emailNotAllowed"
  | "emailTaken"
  | "externalAccountExists"
  | "identifierNotFound"
  | "imageInvalid"
  | "lastSignInMethod"
  | "linkClientMismatch"
  | "linkExpired"
  | "linkFailed"
  | "methodUnavailable"
  | "network"
  | "oauthCanceled"
  | "passwordIncorrect"
  | "passwordPwned"
  | "passwordSameAsCurrent"
  | "passwordTooLong"
  | "passwordTooShort"
  | "passwordWeak"
  | "required"
  | "tooManyRequests"
  | "unknown";

export interface AuthError {
  code: string;
  field: AuthField | null;
  message: AuthErrorMessage;
}

const messagesByCode: Record<string, AuthErrorMessage> = {
  cannot_delete_last_identification: "lastSignInMethod",
  captcha_invalid: "captchaFailed",
  captcha_missing_token: "captchaFailed",
  captcha_unavailable: "captchaFailed",
  client_mismatch: "linkClientMismatch",
  expired: "linkExpired",
  external_account_exists: "externalAccountExists",
  failed: "linkFailed",
  file_too_large: "imageInvalid",
  form_code_incorrect: "codeIncorrect",
  form_identifier_exists: "emailTaken",
  form_identifier_not_found: "identifierNotFound",
  form_new_password_matches_current: "passwordSameAsCurrent",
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
  identification_deletion_failed: "lastSignInMethod",
  invalid_image_format: "imageInvalid",
  last_identification_deletion_failed: "lastSignInMethod",
  network_error: "network",
  not_allowed_access: "emailNotAllowed",
  oauth_access_denied: "oauthCanceled",
  strategy_for_user_invalid: "methodUnavailable",
  too_many_requests: "tooManyRequests",
  user_locked: "accountLocked",
  verification_expired: "codeExpired",
  verification_failed: "codeUsedUp",
};

const fieldsByParam: Record<string, AuthField> = {
  code: "code",
  current_password: "currentPassword",
  email_address: "email",
  identifier: "email",
  new_password: "newPassword",
  password: "password",
};

const fieldsByCode: Record<string, AuthField> = {
  form_code_incorrect: "code",
  form_identifier_exists: "email",
  form_identifier_not_found: "email",
  form_new_password_matches_current: "newPassword",
  form_password_incorrect: "password",
  form_password_pwned: "password",
  verification_expired: "code",
  verification_failed: "code",
};

interface ErrorDetail {
  code?: unknown;
  meta?: { paramName?: unknown };
}

function readDetail(error: unknown): ErrorDetail | null {
  if (typeof error !== "object" || error === null) return null;
  if ("errors" in error && Array.isArray(error.errors) && error.errors[0]) {
    return error.errors[0];
  }
  return error;
}

export function getAuthError(error: unknown): AuthError {
  const detail = readDetail(error);
  const code = typeof detail?.code === "string" ? detail.code : "unknown";
  const paramName =
    typeof detail?.meta?.paramName === "string" ? detail.meta.paramName : "";
  const field = fieldsByParam[paramName] ?? fieldsByCode[code] ?? null;
  if (code === "form_param_format_invalid" && field === "code") {
    return { code, field, message: "codeIncorrect" };
  }
  if (
    (code === "form_password_incorrect" ||
      code === "form_password_validation_failed") &&
    field === "currentPassword"
  ) {
    return { code, field, message: "currentPasswordIncorrect" };
  }
  return { code, field, message: messagesByCode[code] ?? "unknown" };
}
