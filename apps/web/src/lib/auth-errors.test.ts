import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getAuthError } from "./auth-errors.ts";

function apiError(code: string, paramName?: string) {
  return {
    code: "api_response_error",
    errors: [{ code, message: "", meta: paramName ? { paramName } : {} }],
  };
}

describe("getAuthError", () => {
  test("reads the first API error's code and field", () => {
    assert.deepEqual(
      getAuthError(apiError("form_password_incorrect", "password")),
      {
        code: "form_password_incorrect",
        field: "password",
        message: "passwordIncorrect",
      },
    );
    assert.deepEqual(
      getAuthError(apiError("form_identifier_exists", "email_address")),
      {
        code: "form_identifier_exists",
        field: "email",
        message: "emailTaken",
      },
    );
  });

  test("puts a code error on the code field without a param name", () => {
    assert.deepEqual(getAuthError(apiError("form_code_incorrect")), {
      code: "form_code_incorrect",
      field: "code",
      message: "codeIncorrect",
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
    });
  });

  test("maps current and new password errors to their own fields", () => {
    assert.deepEqual(
      getAuthError(apiError("form_password_incorrect", "current_password")),
      {
        code: "form_password_incorrect",
        field: "currentPassword",
        message: "currentPasswordIncorrect",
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
      },
    );
  });

  test("falls back to a general message for unknown errors", () => {
    assert.deepEqual(getAuthError(apiError("something_new")), {
      code: "something_new",
      field: null,
      message: "unknown",
    });
    assert.equal(getAuthError(new Error("boom")).message, "unknown");
    assert.equal(getAuthError(null).message, "unknown");
  });
});
