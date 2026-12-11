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
  | "codeIncomplete"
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
  | "signUpsUnavailable"
  | "tooManyRequests"
  | "unknown";

export interface AuthError {
  code: string;
  field: AuthField | null;
  message: AuthErrorMessage;
  clerkMessage?: string | null;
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
  user_quota_exceeded: "signUpsUnavailable",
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
  if (
    (code === "form_password_incorrect" ||
      code === "form_password_validation_failed") &&
    field === "currentPassword"
  ) {
    return {
      code,
      field,
      message: "currentPasswordIncorrect",
      clerkMessage: null,
    };
  }
  const message = getMessage(code, readStatus(error));
  const clerkMessage =
    message === "unknown"
      ? (readText(apiDetail?.longMessage) ?? readText(apiDetail?.message))
      : null;
  return { code, field, message, clerkMessage };
}

const fieldsByControlName: Record<string, AuthField> = {
  code: "code",
  currentPassword: "currentPassword",
  email: "email",
  newPassword: "newPassword",
  password: "password",
};

export interface ConstrainedControl {
  name: string;
  validity: Pick<
    ValidityState,
    "valid" | "valueMissing" | "typeMismatch" | "tooShort"
  >;
}

export function getConstraintError<TControl extends ConstrainedControl>(
  controls: Iterable<TControl>,
): { control: TControl; error: AuthError } | null {
  for (const control of controls) {
    const field = fieldsByControlName[control.name];
    if (!field || control.validity.valid) continue;
    const { validity } = control;
    const message: AuthErrorMessage = validity.valueMissing
      ? "required"
      : field === "code"
        ? "codeIncomplete"
        : validity.typeMismatch
          ? "emailInvalid"
          : validity.tooShort
            ? "passwordTooShort"
            : "unknown";
    return { control, error: { code: "form_constraint", field, message } };
  }
  return null;
}
