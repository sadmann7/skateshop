import { expect, test } from "@playwright/test";

test("pages and API responses only allow same-origin framing", async ({
  request,
}) => {
  for (const path of ["/", "/s/kickflip", "/api/uploadthing"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(200);
    const headers = response.headers();
    expect
      .soft(headers["content-security-policy"], path)
      .toBe("frame-ancestors 'self'");
    expect.soft(headers["x-frame-options"], path).toBe("SAMEORIGIN");
  }
});
