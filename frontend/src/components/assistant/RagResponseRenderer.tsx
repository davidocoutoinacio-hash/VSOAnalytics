"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AlertCircle, ChevronDown, ChevronUp, FileText, Tag, Zap } from "lucide-react";

import { cn } from "@/lib/cn";

const RX_TRATATIVA = /^🎯\s*(TRATATIVA\s*\d+[:\s]*.*)/i;
const RX_MACRO = /^📋\s*Macro[:\s]+/i;
const RX_ARTICLE = /^📂\s*(Artigo|Fonte)[:\s]+/i;
const RX_WARN = /^⚠️/;
const RX_TREE = /^[├└]─\s*/;

interface TratativaBlock {
  header: string;
  lines: string[];
}
interface ParsedResponse {
  intro: string;
  tratativas: TratativaBlock[];
}

function parseResponse(text: string): ParsedResponse {
  const lines = text.split("\n");
  const introLines: string[] = [];
  const tratativas: TratativaBlock[] = [];
  let current: TratativaBlock | null = null;

  for (const line of lines) {
    const tm = line.match(RX_TRATATIVA);
    if (tm) {
      if (current) tratativas.push(current);
      current = { header: tm[1], lines: [] };
    } else if (current) {
      current.lines.push(line);
    } else {
      introLines.push(line);
    }
  }
  if (current) tratativas.push(current);
  return { intro: introLines.join("\n"), tratativas };
}

function Prose({ text, compact = false }: { text: string; compact?: boolean }) {
  const base = compact ? "text-xs" : "text-sm";
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ children }) => <p className={cn(base, "leading-relaxed text-slate-700 mb-2 last:mb-0")}>{children}</p>,
        strong: ({ children }) => <strong className="font-semibold text-slate-800">{children}</strong>,
        em: ({ children }) => <em className="italic text-slate-600">{children}</em>,
        ul: ({ children }) => (
          <ul className={cn(base, "list-disc list-inside space-y-0.5 my-1.5 pl-1 text-slate-700")}>{children}</ul>
        ),
        ol: ({ children }) => (
          <ol className={cn(base, "list-decimal list-inside space-y-0.5 my-1.5 pl-1 text-slate-700")}>{children}</ol>
        ),
        li: ({ children }) => <li className="leading-snug">{children}</li>,
        code: ({ children }) => (
          <code className="text-[11px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-mono">{children}</code>
        ),
        blockquote: ({ children }) => (
          <blockquote className="border-l-2 border-brand-primary-light pl-3 text-slate-500 italic text-xs my-1.5">{children}</blockquote>
        ),
        h1: ({ children }) => <h1 className="text-sm font-bold text-slate-800 mt-3 mb-1.5">{children}</h1>,
        h2: ({ children }) => <h2 className="text-sm font-bold text-slate-800 mt-2 mb-1">{children}</h2>,
        h3: ({ children }) => <h3 className="text-xs font-semibold text-slate-700 mt-2 mb-0.5">{children}</h3>,
        hr: () => <hr className="border-slate-200 my-2" />,
      }}
    >
      {text}
    </ReactMarkdown>
  );
}

function TratativaContent({ lines }: { lines: string[] }) {
  const segments: React.ReactNode[] = [];
  const textBuf: string[] = [];
  let key = 0;

  const flush = () => {
    const md = textBuf.join("\n").trim();
    if (md) segments.push(<Prose key={key++} text={md} compact />);
    textBuf.length = 0;
  };

  for (const line of lines) {
    if (RX_MACRO.test(line)) {
      flush();
      const val = line.replace(RX_MACRO, "").replace(/^[""]|[""]$/g, "").trim();
      segments.push(
        <div key={key++} className="flex items-start gap-2 bg-brand-primary-lighter border border-brand-primary-light rounded-xl px-3 py-2 mt-2">
          <Tag className="w-3.5 h-3.5 text-brand mt-0.5 shrink-0" />
          <span className="text-[11px] font-semibold text-brand-primary-dark leading-snug">{val}</span>
        </div>
      );
    } else if (RX_ARTICLE.test(line)) {
      flush();
      const val = line.replace(RX_ARTICLE, "").trim();
      segments.push(
        <div key={key++} className="flex items-center gap-2 text-slate-400 text-xs mt-1.5">
          <FileText className="w-3 h-3 shrink-0" />
          <span className="truncate">{val}</span>
        </div>
      );
    } else if (RX_WARN.test(line)) {
      flush();
      segments.push(
        <div
          key={key++}
          className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mt-2 text-amber-800 text-xs"
        >
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-500" />
          <span>{line.replace(/^⚠️\s*/, "")}</span>
        </div>
      );
    } else if (RX_TREE.test(line)) {
      textBuf.push("- " + line.replace(RX_TREE, ""));
    } else {
      textBuf.push(line);
    }
  }
  flush();
  return <div className="space-y-0.5">{segments}</div>;
}

const COLORS = [
  { bg: "bg-brand", light: "bg-brand-primary-lighter", border: "border-brand-primary-light" },
  { bg: "bg-violet-600", light: "bg-violet-50", border: "border-violet-200" },
  { bg: "bg-emerald-600", light: "bg-emerald-50", border: "border-emerald-200" },
];

function TratativaCard({ block, index }: { block: TratativaBlock; index: number }) {
  const [expanded, setExpanded] = useState(false);
  const c = COLORS[index % COLORS.length];

  const macroLines = block.lines.filter((l) => RX_MACRO.test(l));
  const detailLines = block.lines.filter((l) => !RX_MACRO.test(l));

  return (
    <div className={cn("rounded-2xl border overflow-hidden shadow-sm", c.border)}>
      <div className={cn("flex items-center gap-2.5 px-4 py-3", c.bg)}>
        <Zap className="w-3.5 h-3.5 text-white/80 shrink-0" />
        <span className="text-white font-semibold text-xs tracking-wide flex-1">{block.header}</span>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20 text-white">#{index + 1}</span>
      </div>

      <div className={cn("px-4 pt-2 pb-3", c.light)}>
        {macroLines.map((l, i) => {
          const val = l.replace(RX_MACRO, "").replace(/^[""]|[""]$/g, "").trim();
          return (
            <div key={i} className="flex items-start gap-2 bg-white border border-brand-primary-light rounded-xl px-3 py-2 mt-2 shadow-sm">
              <Tag className="w-3.5 h-3.5 text-brand mt-0.5 shrink-0" />
              <span className="text-[11px] font-semibold text-brand-primary-dark leading-snug">{val}</span>
            </div>
          );
        })}

        {detailLines.some((l) => l.trim()) && (
          <>
            <div className={cn("overflow-hidden transition-all duration-300", expanded ? "max-h-[600px]" : "max-h-0")}>
              <div className="pt-2 pb-1">
                <TratativaContent lines={detailLines} />
              </div>
            </div>
            <button
              onClick={() => setExpanded(!expanded)}
              className="flex items-center gap-1.5 mt-2 text-[11px] font-semibold text-slate-400 hover:text-slate-600 transition-colors"
            >
              {expanded ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" /> Ocultar detalhes
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" /> Ver detalhes
                </>
              )}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function RagResponseRenderer({ text }: { text: string }) {
  const { intro, tratativas } = parseResponse(text);

  return (
    <div className="space-y-3">
      {intro.trim() && <Prose text={intro} />}

      {tratativas.length > 0 && (
        <div className="space-y-2.5">
          {tratativas.map((block, i) => (
            <TratativaCard key={i} block={block} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}
