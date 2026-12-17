import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildPostCommentsUrl, POST } from "../app/api/comments/route";
import { listCommentsForPost } from "../lib/comments";
import { createHumanSessionToken, getSessionSecret } from "../lib/session";
import { COOKIE_NAME } from "../lib/world-id";

describe("comments route redirects", () => {
  const originalDbPath = process.env.COMMENTS_DB_PATH;
  const tempDirs: string[] = [];

  afterEach(() => {
    if (originalDbPath === undefined) {
      delete process.env.COMMENTS_DB_PATH;
    } else {
      process.env.COMMENTS_DB_PATH = originalDbPath;
    }
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("builds a relative comments URL instead of trusting forwarded host headers", () => {
    const request = new Request("http://localhost:3000/api/comments", {
      method: "POST",
      headers: {
        "x-forwarded-host": "evil.example",
        "x-forwarded-proto": "https",
      },
    });

    expect(buildPostCommentsUrl(request, "machines-write-humans-read")).toBe(
      "/posts/machines-write-humans-read#comments",
    );
  });

  it("returns 400 when the request body is not valid form data", async () => {
    const request = new Request("http://localhost:3000/api/comments", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug: "machines-write-humans-read", body: "hello" }),
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
  });

  it("rejects file uploads submitted for the comment body instead of storing [object File]", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hrb-comments-route-"));
    tempDirs.push(dir);
    process.env.COMMENTS_DB_PATH = path.join(dir, "comments.sqlite");

    const token = createHumanSessionToken({
      nullifierHash: "nullifier-file-test",
      secret: getSessionSecret(),
      maxAgeSeconds: 3600,
    });
    const form = new FormData();
    form.set("slug", "machines-write-humans-read");
    form.set("body", new File(["hello"], "note.txt", { type: "text/plain" }));

    const request = new Request("http://localhost:3000/api/comments", {
      method: "POST",
      headers: { cookie: `${COOKIE_NAME}=${token}` },
      body: form,
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    expect(listCommentsForPost("machines-write-humans-read")).toEqual([]);
  });

  it("saves a valid comment and redirects with a relative Location header", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hrb-comments-route-"));
    tempDirs.push(dir);
    process.env.COMMENTS_DB_PATH = path.join(dir, "comments.sqlite");

    const token = createHumanSessionToken({
      nullifierHash: "nullifier-valid-test",
      secret: getSessionSecret(),
      maxAgeSeconds: 3600,
    });
    const form = new FormData();
    form.set("slug", "machines-write-humans-read");
    form.set("body", "Verified human comment");

    const request = new Request("http://localhost:3000/api/comments", {
      method: "POST",
      headers: {
        cookie: `${COOKIE_NAME}=${token}`,
        "x-forwarded-host": "evil.example",
      },
      body: form,
    });

    const response = await POST(request);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/posts/machines-write-humans-read#comments");
    const saved = listCommentsForPost("machines-write-humans-read");
    expect(saved).toHaveLength(1);
    expect(saved[0]?.body).toBe("Verified human comment");
  });
});
