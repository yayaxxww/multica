import { describe, expect, it } from "vitest";
import { markdownOutlineToTree } from "./markmap-outline";

describe("markdownOutlineToTree", () => {
  it("returns null for empty or whitespace-only source", () => {
    expect(markdownOutlineToTree("")).toBeNull();
    expect(markdownOutlineToTree("   \n\n  ")).toBeNull();
  });

  it("collapses a single top-level heading into the tree root", () => {
    const tree = markdownOutlineToTree("# Root\n- child");
    expect(tree?.content).toBe("Root");
    expect(tree?.children).toHaveLength(1);
    expect(tree?.children[0]?.content).toBe("child");
  });

  it("nests headings by level", () => {
    const tree = markdownOutlineToTree(
      ["# A", "## B", "### C", "## D"].join("\n"),
    );
    expect(tree?.content).toBe("A");
    expect(tree?.children.map((n) => n.content)).toEqual(["B", "D"]);
    expect(tree?.children[0]?.children.map((n) => n.content)).toEqual(["C"]);
  });

  it("nests list items by indentation under the nearest heading", () => {
    const tree = markdownOutlineToTree(
      ["# Root", "- one", "  - one.a", "- two"].join("\n"),
    );
    expect(tree?.children.map((n) => n.content)).toEqual(["one", "two"]);
    expect(tree?.children[0]?.children.map((n) => n.content)).toEqual(["one.a"]);
  });

  it("wraps multiple top-level headings in an unlabeled root", () => {
    const tree = markdownOutlineToTree("# A\n# B");
    expect(tree?.content).toBe("");
    expect(tree?.children.map((n) => n.content)).toEqual(["A", "B"]);
  });

  it("treats plain paragraph lines as siblings under the current node", () => {
    const tree = markdownOutlineToTree(["# Root", "note one", "note two"].join("\n"));
    expect(tree?.children.map((n) => n.content)).toEqual(["note one", "note two"]);
  });

  it("HTML-escapes node text so raw markup cannot inject into the SVG", () => {
    const tree = markdownOutlineToTree('# <img src=x onerror="alert(1)">');
    expect(tree?.content).toBe("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });

  it("supports ordered list markers", () => {
    const tree = markdownOutlineToTree(["# Root", "1. first", "2. second"].join("\n"));
    expect(tree?.children.map((n) => n.content)).toEqual(["first", "second"]);
  });
});
