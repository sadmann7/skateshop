import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getAuthError, getConstraintError } from "./auth-errors.ts";

function apiError(code: string, paramName?: string) {
  return {
    code: "api_response_error",
    errors: [{ code, message: "", meta: paramName ? { paramName } : {} }],
  };
}

function clerkResponseError(
  status: number,
  detail: { code: string; message: string; longMessage?: string },
) {
  return Object.assign(new Error(detail.message), {
    clerkError: true,
    code: "api_response_error",
    status,
    errors: [{ ...detail, meta: {} }],
  });
}

describe("getAuthError", () => {
  test("reads the first API error's code and field", () => {
    assert.deepEqual(
      getAuthError(apiError("form_password_incorrect", "password")),
      {
        code: "form_password_incorrect",
        field: "password",
        message: "passwordIncorrect",
        clerkMessage: null,
      },
    );
    assert.deepEqual(
      getAuthError(apiError("form_identifier_exists", "email_address")),
      {
        code: "form_identifier_exists",
        field: "email",
        message: "emailTaken",
        clerkMessage: null,
      },
    );
  });

  test("puts a code error on the code field without a param name", () => {
    assert.deepEqual(getAuthError(apiError("form_code_incorrect")), {
      code: "form_code_incorrect",
      field: "code",
      message: "codeIncorrect",
      clerkMessage: null,
    });
  });

  test("says a malformed code is incorrect, not an invalid email", () => {
    assert.equal(
      getAuthError(apiError("form_param_format_invalid", "code")).message,
      "codeIncorrect",
    );
    assert.equal(
      getAuthError(apiError("form_param_format_invalid", "email_address"))
        .message,
      "emailInvalid",
    );
  });

  test("reads a runtime error's own code", () => {
    assert.deepEqual(getAuthError({ code: "expired" }), {
      code: "expired",
      field: null,
      message: "linkExpired",
      clerkMessage: null,
    });
  });

  test("maps current and new password errors to their own fields", () => {
    assert.deepEqual(
      getAuthError(apiError("form_password_incorrect", "current_password")),
      {
        code: "form_password_incorrect",
        field: "currentPassword",
        message: "currentPasswordIncorrect",
        clerkMessage: null,
      },
    );
    assert.deepEqual(
      getAuthError(
        apiError("form_password_validation_failed", "current_password"),
      ),
      {
        code: "form_password_validation_failed",
        field: "currentPassword",
        message: "currentPasswordIncorrect",
        clerkMessage: null,
      },
    );
    assert.deepEqual(
      getAuthError(
        apiError("form_new_password_matches_current", "new_password"),
      ),
      {
        code: "form_new_password_matches_current",
        field: "newPassword",
        message: "passwordSameAsCurrent",
        clerkMessage: null,
      },
    );
  });

  test("says in our words when sign-ups hit the user quota", () => {
    const error = clerkResponseError(403, {
      code: "user_quota_exceeded",
      message: "User quota exceeded",
      longMessage: "You have reached your limit of 500 users.",
    });
    assert.deepEqual(getAuthError(error), {
      code: "user_quota_exceeded",
      field: null,
      message: "signUpsUnavailable",
      clerkMessage: null,
    });
  });

  test("says in our words when Clerk rate limits, with or without a code", () => {
    const limited = clerkResponseError(429, {
      code: "too_many_requests",
      message: "Too many requests",
    });
    assert.equal(getAuthError(limited).message, "tooManyRequests");
    const uncoded = clerkResponseError(429, {
      code: "rate_limited_somewhere_new",
      message: "Slow down",
    });
    assert.equal(getAuthError(uncoded).message, "tooManyRequests");
    assert.equal(getAuthError(uncoded).clerkMessage, null);
  });

  test("keeps Clerk's own words for a code it doesn't map", () => {
    const error = clerkResponseError(422, {
      code: "something_new",
      message: "Something new",
      longMessage: "Something new happened to this sign-up.",
    });
    assert.deepEqual(getAuthError(error), {
      code: "something_new",
      field: null,
      message: "unknown",
      clerkMessage: "Something new happened to this sign-up.",
    });
    const short = clerkResponseError(422, {
      code: "something_new",
      message: "Something new",
    });
    assert.equal(getAuthError(short).clerkMessage, "Something new");
  });

  test("falls back to a general message when Clerk gives no words", () => {
    assert.deepEqual(getAuthError(apiError("something_new")), {
      code: "something_new",
      field: null,
      message: "unknown",
      clerkMessage: null,
    });
    assert.deepEqual(getAuthError(new Error("boom")), {
      code: "unknown",
      field: null,
      message: "unknown",
      clerkMessage: null,
    });
    assert.equal(getAuthError(null).message, "unknown");
  });
});

function control(
  name: string,
  invalid: "valueMissing" | "typeMismatch" | "tooShort" | null = null,
) {
  return {
    name,
    validity: {
      valid: invalid === null,
      valueMissing: invalid === "valueMissing",
      typeMismatch: invalid === "typeMismatch",
      tooShort: invalid === "tooShort",
    },
  };
}

describe("getConstraintError", () => {
  test("puts the form's own message on the first invalid field", () => {
    const email = control("email", "valueMissing");
    const result = getConstraintError([
      control("username"),
      email,
      control("password", "valueMissing"),
    ]);
    assert.equal(result?.control, email);
    assert.deepEqual(result?.error, {
      code: "form_constraint",
      field: "email",
      message: "required",
    });
  });

  test("names a malformed email and a short password", () => {
    assert.equal(
      getConstraintError([control("email", "typeMismatch")])?.error.message,
      "emailInvalid",
    );
    assert.deepEqual(
      getConstraintError([control("newPassword", "tooShort")])?.error,
      {
        code: "form_constraint",
        field: "newPassword",
        message: "passwordTooShort",
      },
    );
  });

  test("asks for the full code when a code is cut short", () => {
    assert.deepEqual(getConstraintError([control("code", "tooShort")])?.error, {
      code: "form_constraint",
      field: "code",
      message: "codeIncomplete",
    });
  });

  test("returns null when every field is valid or isn't an auth field", () => {
    assert.equal(
      getConstraintError([
        control("email"),
        control("captcha", "valueMissing"),
      ]),
      null,
    );
  });
});
