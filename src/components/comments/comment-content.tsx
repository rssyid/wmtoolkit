"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import {
  parseCommentContent,
  type CommentInlineNode,
  type ProjectDocumentReference,
} from "@/lib/comment-format-utils";
import { cn } from "@/lib/utils";
import type { AppUser } from "@/types";

interface CommentContentProps {
  content: string;
  users: AppUser[];
  documentRefs?: ProjectDocumentReference[];
  onDocumentLinkClick?: () => void;
  className?: string;
}

function renderInlineNodes(
  nodes: CommentInlineNode[],
  userNameMap: Map<string, string>,
  docRefMap: Map<string, ProjectDocumentReference>,
  onDocumentLinkClick: (() => void) | undefined,
  keyPrefix: string
): React.ReactNode[] {
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (node.type) {
      case "text":
        return <React.Fragment key={key}>{node.text}</React.Fragment>;
      case "bold":
        return (
          <strong key={key} className="font-semibold text-ink-primary">
            {renderInlineNodes(
              node.children,
              userNameMap,
              docRefMap,
              onDocumentLinkClick,
              key
            )}
          </strong>
        );
      case "italic":
        return (
          <em key={key} className="italic">
            {renderInlineNodes(
              node.children,
              userNameMap,
              docRefMap,
              onDocumentLinkClick,
              key
            )}
          </em>
        );
      case "underline":
        return (
          <u key={key} className="underline underline-offset-2">
            {renderInlineNodes(
              node.children,
              userNameMap,
              docRefMap,
              onDocumentLinkClick,
              key
            )}
          </u>
        );
      case "strike":
        return (
          <s key={key} className="line-through text-ink-muted">
            {renderInlineNodes(
              node.children,
              userNameMap,
              docRefMap,
              onDocumentLinkClick,
              key
            )}
          </s>
        );
      case "code": {
        const matchedDoc = docRefMap.get(node.text.trim().toLowerCase());
        if (matchedDoc) {
          return (
            <Link
              key={key}
              href={matchedDoc.href}
              onClick={onDocumentLinkClick}
              title={`Buka ${matchedDoc.kindLabel} ${matchedDoc.code} (${matchedDoc.subtitle})`}
              className="mx-0.5 inline-flex items-center gap-1 rounded-xs border border-status-info-border bg-status-info-bg px-1.5 py-0.5 font-mono text-[11px] font-medium leading-tight text-status-info-text tabular-nums transition-colors duration-100 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <span>{node.text}</span>
              <ArrowUpRight className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          );
        }
        return (
          <code
            key={key}
            className="rounded-xs border border-line-subtle bg-sidebar px-1 py-0.5 font-mono text-[11px] text-ink-primary"
          >
            {node.text}
          </code>
        );
      }
      case "mention": {
        const canonicalName =
          userNameMap.get(node.label.toLowerCase()) || node.label;
        return (
          <span
            key={key}
            className="mx-0.5 inline-flex items-center rounded-xs border border-brand-border bg-brand-subtle px-1.5 py-0.5 text-[11px] font-medium leading-tight text-brand-subtle-text"
          >
            @{canonicalName}
          </span>
        );
      }
    }
  });
}

export function CommentContent({
  content,
  users,
  documentRefs = [],
  onDocumentLinkClick,
  className,
}: CommentContentProps) {
  const { knownNames, userNameMap } = React.useMemo(() => {
    const map = new Map<string, string>();
    const names: string[] = [];
    for (const user of users) {
      if (user.name) {
        map.set(user.name.toLowerCase(), user.name);
        names.push(user.name);
      }
    }
    return { knownNames: names, userNameMap: map };
  }, [users]);

  const docRefMap = React.useMemo(() => {
    const map = new Map<string, ProjectDocumentReference>();
    for (const doc of documentRefs) {
      map.set(doc.code.toLowerCase(), doc);
      if (doc.secondaryCode && !map.has(doc.secondaryCode.toLowerCase())) {
        map.set(doc.secondaryCode.toLowerCase(), doc);
      }
    }
    return map;
  }, [documentRefs]);

  const blocks = React.useMemo(
    () => parseCommentContent(content, knownNames),
    [content, knownNames]
  );

  if (blocks.length === 0) {
    return null;
  }

  return (
    <div
      className={cn(
        "space-y-1.5 break-words text-xs leading-relaxed text-ink-primary",
        className
      )}
    >
      {blocks.map((block, blockIdx) => {
        if (block.type === "paragraph") {
          return (
            <p key={`p-${blockIdx}`} className="leading-relaxed">
              {block.lines.map((lineNodes, lineIdx) => (
                <React.Fragment key={`p-${blockIdx}-l-${lineIdx}`}>
                  {lineIdx > 0 && <br />}
                  {renderInlineNodes(
                    lineNodes,
                    userNameMap,
                    docRefMap,
                    onDocumentLinkClick,
                    `p-${blockIdx}-l-${lineIdx}`
                  )}
                </React.Fragment>
              ))}
            </p>
          );
        }

        if (block.type === "bullet_list") {
          return (
            <ul
              key={`ul-${blockIdx}`}
              className="my-1 list-disc space-y-0.5 pl-5"
            >
              {block.items.map((itemNodes, itemIdx) => (
                <li key={`ul-${blockIdx}-${itemIdx}`} className="leading-relaxed">
                  {renderInlineNodes(
                    itemNodes,
                    userNameMap,
                    docRefMap,
                    onDocumentLinkClick,
                    `ul-${blockIdx}-${itemIdx}`
                  )}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <ol
            key={`ol-${blockIdx}`}
            start={block.items[0]?.index ?? 1}
            className="my-1 list-decimal space-y-0.5 pl-5 tabular-nums"
          >
            {block.items.map((item, itemIdx) => (
              <li
                key={`ol-${blockIdx}-${itemIdx}`}
                value={item.index}
                className="leading-relaxed"
              >
                {renderInlineNodes(
                  item.nodes,
                  userNameMap,
                  docRefMap,
                  onDocumentLinkClick,
                  `ol-${blockIdx}-${itemIdx}`
                )}
              </li>
            ))}
          </ol>
        );
      })}
    </div>
  );
}
