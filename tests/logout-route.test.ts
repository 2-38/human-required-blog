import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "../app/api/logout/route";
import { COOKIE_NAME } from "../lib/world-id";

describe("logout route", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("redirects with a relative Location header and clears the session cookie with matching attributes", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const request = new Request("http://localhost:3000/api/logout", {
      method: "POST",
      headers: {
        "x-forwarded-host": "evil.example",
      },
    });

    const response = await POST(request);

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/");
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${COOKIE_NAME}=;`);
    expect(setCookie).toContain("Path=/");
    expect(setCookie).toContain("Max-Age=0");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Secure");
    expect(setCookie.toLowerCase()).toContain("samesite=lax");
  });

  it("omits Secure outside production while preserving relative redirect and cookie flags", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const response = await POST(new Request("http://localhost:3000/api/logout", { method: "POST" }));

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/");
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).not.toContain("Secure");
    expect(setCookie.toLowerCase()).toContain("samesite=lax");
  });
});
