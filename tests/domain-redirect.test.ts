import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";

describe("canonical domain redirect", () => {
  it("permanently redirects the legacy hostname and preserves the URL", () => {
    const request = new NextRequest(
      "https://human-required-blog.ninomiya.run/posts/machines-write-humans-read?source=legacy",
    );

    const response = proxy(request);

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://human-required-blog.2-38.com/posts/machines-write-humans-read?source=legacy",
    );
  });

  it("uses forwarded host information behind the Cloudflare Tunnel", () => {
    const request = new NextRequest("http://127.0.0.1:3000/posts/machines-write-humans-read?source=tunnel", {
      headers: {
        host: "127.0.0.1:3000",
        "x-forwarded-host": "human-required-blog.ninomiya.run",
        "x-forwarded-proto": "https",
      },
    });

    const response = proxy(request);

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://human-required-blog.2-38.com/posts/machines-write-humans-read?source=tunnel",
    );
  });

  it("uses only the first forwarded host and ignores its port and case", () => {
    const request = new NextRequest("http://127.0.0.1:3000/posts/example?tag=a&tag=b", {
      headers: {
        "x-forwarded-host": "Human-Required-Blog.Ninomiya.Run:443, proxy.example",
      },
    });

    const response = proxy(request);

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://human-required-blog.2-38.com/posts/example?tag=a&tag=b");
  });

  it("does not redirect the canonical hostname", () => {
    const request = new NextRequest("https://human-required-blog.2-38.com/");

    const response = proxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("never redirects to an external host on scheme-relative or backslash-prefixed paths", () => {
    const doubleSlash = new NextRequest("https://human-required-blog.ninomiya.run//evil.example/phish?x=1");
    const doubleSlashRes = proxy(doubleSlash);
    expect(doubleSlashRes.status).toBe(308);
    expect(doubleSlashRes.headers.get("location")).toBe("https://human-required-blog.2-38.com/evil.example/phish?x=1");

    const forwardedDoubleSlash = new NextRequest("http://127.0.0.1:3000///evil.example/a/b", {
      headers: { "x-forwarded-host": "human-required-blog.ninomiya.run" },
    });
    const forwardedRes = proxy(forwardedDoubleSlash);
    expect(forwardedRes.status).toBe(308);
    expect(forwardedRes.headers.get("location")).toBe("https://human-required-blog.2-38.com/evil.example/a/b");

    const backslashPath = new NextRequest("http://127.0.0.1:3000/posts", {
      headers: { "x-forwarded-host": "human-required-blog.ninomiya.run" },
    });
    Object.defineProperty(backslashPath.nextUrl, "pathname", { value: "/\\evil.example/phish" });
    const backslashRes = proxy(backslashPath);
    expect(backslashRes.status).toBe(308);
    expect(backslashRes.headers.get("location")).toBe("https://human-required-blog.2-38.com/evil.example/phish");
  });
});
