import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "../app/api/verify/route";
import { getSessionSecret, verifyHumanSessionToken } from "../lib/session";
import { COOKIE_NAME } from "../lib/world-id";

describe("verify route", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("returns 400 for malformed or non-object JSON bodies", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected fetch"));

    const malformed = await POST(
      new Request("http://localhost:3000/api/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{not-json",
      }),
    );
    expect(malformed.status).toBe(400);

    for (const raw of ["null", "[]", '"hello"', "42"]) {
      const response = await POST(
        new Request("http://localhost:3000/api/verify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: raw,
        }),
      );
      expect(response.status).toBe(400);
    }

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects mismatched or path-traversal rp_id overrides instead of contacting World ID", async () => {
    vi.stubEnv("WORLD_RP_ID", "rp_configured");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected fetch"));

    for (const rpId of ["rp_attacker", "../other", "", 123]) {
      const response = await POST(
        new Request("http://localhost:3000/api/verify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            rp_id: rpId,
            idkitResponse: { nullifier_hash: "0x123" },
          }),
        }),
      );
      expect(response.status).toBe(400);
    }

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects non-object idkitResponse payloads", async () => {
    vi.stubEnv("WORLD_RP_ID", "rp_configured");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected fetch"));

    for (const bad of ["proof", ["proof"], 123, true]) {
      const response = await POST(
        new Request("http://localhost:3000/api/verify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            rp_id: "rp_configured",
            idkitResponse: bad,
          }),
        }),
      );
      expect(response.status).toBe(400);
    }

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("verifies proofs against the configured server WORLD_RP_ID and sets a valid session cookie", async () => {
    vi.stubEnv("WORLD_RP_ID", "rp_configured");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, nullifier_hash: "0xverified" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const response = await POST(
      new Request("http://localhost:3000/api/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          rp_id: "rp_configured",
          idkitResponse: { proof: "0xproof" },
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://developer.world.org/api/v4/verify/rp_configured",
      expect.objectContaining({ method: "POST" }),
    );
    const cookie = response.cookies.get(COOKIE_NAME)?.value;
    expect(verifyHumanSessionToken(cookie, { secret: getSessionSecret() })?.nullifierHash).toBe("0xverified");
  });

  it("rejects non-string nullifiers returned by verification", async () => {
    vi.stubEnv("WORLD_RP_ID", "rp_configured");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, nullifier_hash: 12345 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const response = await POST(
      new Request("http://localhost:3000/api/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          idkitResponse: { proof: "0xproof" },
        }),
      }),
    );

    expect(response.status).toBe(400);
  });
});
