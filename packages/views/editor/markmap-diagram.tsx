"use client";

/**
 * MarkmapDiagram — inline mind-map renderer for fenced ```markmap code
 * blocks.
 *
 * Mirrors the MermaidDiagram / HtmlBlockPreview pattern: `markmap-view` is
 * dynamically imported so it never lands in the initial bundle, and the tree
 * is built by the local `markdownOutlineToTree` transformer rather than
 * markmap-lib (see that file's header for why).
 *
 * Unlike Mermaid this renders straight into an owned `<svg>` rather than a
 * sandboxed iframe: the node content is our own HTML-escaped plain text, not
 * arbitrary third-party markup, so there is nothing here that needs an
 * isolation boundary. markmap-view's own zoom/pan (d3-zoom on the svg) is
 * used as-is instead of the custom drag-to-scroll + full-screen viewer
 * Mermaid has, which keeps this a proportionate first version.
 */

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@multica/ui/lib/utils";
import { copyText } from "@multica/ui/lib/clipboard";
import { useT } from "../i18n";
import { markdownOutlineToTree } from "./utils/markmap-outline";

type MarkmapCtor = typeof import("markmap-view").Markmap;

let markmapCtorPromise: Promise<MarkmapCtor> | null = null;

function getMarkmapCtor(): Promise<MarkmapCtor> {
  markmapCtorPromise ??= import("markmap-view").then(({ Markmap }) => Markmap);
  return markmapCtorPromise;
}

// Fixed preview height, matching the HTML block preview's fixed-height
// approach rather than Mermaid's measured/cached natural size: a mind map has
// no single "natural" aspect ratio the way a diagram does, and markmap-view's
// own zoom/pan/fit already lets the reader navigate inside a stable box.
export const MARKMAP_PREVIEW_HEIGHT_PX = 360;

export function MarkmapDiagram({ chart, className }: { chart: string; className?: string }) {
  const { t } = useT("editor");
  const svgRef = useRef<SVGSVGElement>(null);
  const markmapRef = useRef<InstanceType<MarkmapCtor> | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function render() {
      const tree = markdownOutlineToTree(chart);
      if (!tree) {
        if (!cancelled) {
          setReady(false);
          setError(t(($) => $.markmap.render_error));
        }
        return;
      }

      try {
        const Markmap = await getMarkmapCtor();
        if (cancelled || !svgRef.current) return;

        markmapRef.current ??= Markmap.create(svgRef.current, {
          duration: 200,
        });
        await markmapRef.current.setData(tree);
        await markmapRef.current.fit();
        if (cancelled) return;
        setError(null);
        setReady(true);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t(($) => $.markmap.render_error));
        }
      }
    }

    void render();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `t` is stable per i18n contract
  }, [chart]);

  // Destroy on unmount only — the effect above reuses the same instance
  // across chart updates via setData(), matching Mermaid's re-render-not-
  // remount approach so pan/zoom state survives incidental re-renders.
  useEffect(() => {
    return () => {
      markmapRef.current?.destroy();
      markmapRef.current = null;
    };
  }, []);

  const handleCopySource = async () => {
    if (await copyText(chart)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className={cn("code-block-wrapper group/code relative my-3", className)}>
      <div className="absolute top-0 right-0 z-10 flex items-center gap-1.5 px-2 py-1.5 opacity-0 transition-opacity group-hover/code:opacity-100 focus-within:opacity-100">
        <span className="text-xs text-muted-foreground select-none">markmap</span>
        <button
          type="button"
          onClick={handleCopySource}
          className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          title={t(($) => $.code_block.copy_code)}
          aria-label={t(($) => $.code_block.copy_code)}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
      </div>
      <div
        className="markmap-diagram relative overflow-hidden rounded-md border border-border/60 bg-background"
        style={{ height: MARKMAP_PREVIEW_HEIGHT_PX }}
      >
        <svg ref={svgRef} className="h-full w-full" aria-label={t(($) => $.markmap.viewer_title)} />
        {error && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-xs text-muted-foreground">
            {error}
          </div>
        )}
        {!ready && !error && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">
            {t(($) => $.markmap.rendering)}
          </div>
        )}
      </div>
    </div>
  );
}
