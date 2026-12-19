import { describe, expect, it } from "vitest";
import { getAllPosts, getPostBySlug, renderMarkdownToHtml } from "../lib/posts";

describe("posts", () => {
  it("loads public metadata without leaking the gated body", () => {
    const posts = getAllPosts();

    expect(posts.length).toBeGreaterThan(0);
    expect(posts[0]).toMatchObject({
      slug: expect.any(String),
      title: expect.any(String),
      excerpt: expect.any(String),
    });
    expect(posts[0]).not.toHaveProperty("body");
  });

  it("rejects misspelled slugs instead of silently opening a different article", () => {
    expect(() => getPostBySlug("machines-write-humans-read!")).toThrow("Post not found");
    expect(() => getPostBySlug("machines-write- humans-read")).toThrow("Post not found");
  });

  it("loads a full post body by slug for verified humans", () => {
    const post = getPostBySlug("machines-write-humans-read");

    expect(post.title).toContain("Machines Write");
    expect(post.body).toContain("human-only reading space");
  });

  it("preserves Markdown link tooltips alongside their destinations", async () => {
    const html = await renderMarkdownToHtml('[Reference](/guide "Guide to comments")');
    expect(html).toContain(' href="/guide"');
    expect(html).toContain(' title="Guide to comments"');
  });

  it("preserves article links and image descriptions without leaking a referrer", async () => {
    const html = await renderMarkdownToHtml(
      "[Source](https://example.org/?a=1&b=2)\n\n![Chart of weekly visits](/chart.png)",
    );

    const link = html.match(/<a\s[^>]*>/)?.[0];
    const image = html.match(/<img\s[^>]*>/)?.[0];
    expect(link).toContain(' href="https://example.org/?a=1&amp;b=2"');
    expect(link).toContain(' rel="noopener noreferrer"');
    expect(image).toContain(' src="/chart.png"');
    expect(image).toContain(' alt="Chart of weekly visits"');
  });

  it("renders markdown to sanitized html for the article view", async () => {
    const html = await renderMarkdownToHtml(
      "# Hello Human\n\nThis is **verified**.\n\n<script>alert('xss')</script>\n\n<img src=x onerror=alert(1)>",
    );

    expect(html).toContain("<h1>Hello Human</h1>");
    expect(html).toContain("<strong>verified</strong>");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
  });
});
