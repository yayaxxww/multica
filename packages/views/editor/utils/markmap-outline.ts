/**
 * markdownOutlineToTree — lightweight markdown-outline-to-markmap-tree
 * transformer.
 *
 * Deliberately does NOT use markmap-lib's Transformer: that package bundles
 * its own markdown-it + katex + prismjs + highlight.js stack, which fully
 * duplicates the remark/rehype + katex + lowlight pipeline this product
 * already standardized on in rich-content.tsx. This transformer only reads
 * heading levels (`#`..`######`) and list-item indentation to build the node
 * tree markmap-view expects; it does not parse inline markdown (bold,
 * links, etc.) inside a node's text.
 *
 * markmap-view treats `IPureNode.content` as raw HTML (it is set via
 * innerHTML inside an SVG foreignObject), and this text originates from
 * untrusted user content (a comment or chat message fenced code block), so
 * every node's text MUST be HTML-escaped here.
 */

import type { IPureNode } from "markmap-common";

const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const LIST_ITEM_RE = /^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/;

// Any non-heading, non-list line nests at the same relative depth as an
// unindented list item, so consecutive paragraph lines under a heading
// become siblings rather than each other's parent.
const PARAGRAPH_LEVEL = 1000;
// List items always nest below every heading level (1-6); indentation width
// is added on top to preserve relative nesting between list items.
const LIST_LEVEL_BASE = 1000;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface StackEntry {
  level: number;
  node: IPureNode;
}

/**
 * Parses a plain-text markdown outline (as found inside a ```markmap fenced
 * code block) into the tree shape `Markmap.setData` expects.
 *
 * Returns null when the source has no renderable lines, so callers can
 * distinguish "nothing to draw" from an actual tree.
 */
export function markdownOutlineToTree(source: string): IPureNode | null {
  const root: IPureNode = { content: "", children: [] };
  const stack: StackEntry[] = [{ level: 0, node: root }];

  for (const rawLine of source.split("\n")) {
    const line = rawLine.replace(/\r$/, "");
    if (!line.trim()) continue;

    const headingMatch = HEADING_RE.exec(line);
    const listMatch = headingMatch ? null : LIST_ITEM_RE.exec(line);

    let level: number;
    let text: string;
    if (headingMatch) {
      level = headingMatch[1]!.length;
      text = headingMatch[2]!.trim();
    } else if (listMatch) {
      level = LIST_LEVEL_BASE + listMatch[1]!.length;
      text = listMatch[2]!.trim();
    } else {
      level = PARAGRAPH_LEVEL;
      text = line.trim();
    }
    if (!text) continue;

    const node: IPureNode = { content: escapeHtml(text), children: [] };
    while (stack.length > 1 && stack.at(-1)!.level >= level) {
      stack.pop();
    }
    stack.at(-1)!.node.children.push(node);
    stack.push({ level, node });
  }

  if (root.children.length === 0) return null;
  // A single top-level heading reads naturally as the map's root; otherwise
  // keep an unlabeled root joining the top-level sections.
  return root.children.length === 1 ? root.children[0]! : root;
}
