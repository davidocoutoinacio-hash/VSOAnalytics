"use client";

import type { TeamTreeNode } from "@/lib/types";
import { TeamNodeCard } from "./TeamNodeCard";

function TreeBranch({
  node,
  selectedId,
  onSelect,
}: {
  node: TeamTreeNode;
  selectedId: string | null;
  onSelect: (node: TeamTreeNode) => void;
}) {
  return (
    <div className="flex flex-col items-center gap-4">
      <TeamNodeCard node={node} selected={selectedId === node.id} onSelect={() => onSelect(node)} />
      {node.children.length > 0 && (
        <div className="flex items-start gap-4 pl-4 border-l border-mist">
          {node.children.map((child) => (
            <TreeBranch key={child.id} node={child} selectedId={selectedId} onSelect={onSelect} />
          ))}
        </div>
      )}
    </div>
  );
}

export function TeamTree({
  root,
  selectedId,
  onSelect,
}: {
  root: TeamTreeNode;
  selectedId: string | null;
  onSelect: (node: TeamTreeNode) => void;
}) {
  return (
    <div className="flex flex-col items-center gap-6 overflow-x-auto py-4">
      <TeamNodeCard node={root} isRoot selected={selectedId === root.id} onSelect={() => onSelect(root)} />
      {root.children.length > 0 && (
        <div className="flex items-start gap-4">
          {root.children.map((child) => (
            <TreeBranch key={child.id} node={child} selectedId={selectedId} onSelect={onSelect} />
          ))}
        </div>
      )}
      {root.children.length === 0 && <p className="text-sm text-muted">Nenhum liderado ainda.</p>}
    </div>
  );
}
