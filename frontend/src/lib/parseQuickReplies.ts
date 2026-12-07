export interface QuickReplyOption {
  number: string;
  label: string;
}

export interface ParsedMessage {
  options: QuickReplyOption[];
  cleanText: string;
}

const OPTION_REGEX = /^(\d+)\s*[-–]\s*(.+)$/;

export function parseQuickReplies(text: string): ParsedMessage {
  const lines = text.split("\n");

  let blockStart = -1;
  let blockEnd = -1;
  let bestCount = 0;
  let currentStart = -1;
  let count = 0;

  for (let i = 0; i < lines.length; i++) {
    if (OPTION_REGEX.test(lines[i].trim())) {
      if (currentStart === -1) currentStart = i;
      count++;
    } else {
      if (count >= 2 && count > bestCount) {
        bestCount = count;
        blockStart = currentStart;
        blockEnd = i;
      }
      currentStart = -1;
      count = 0;
    }
  }
  // Verifica o último bloco
  if (count >= 2 && count > bestCount) {
    blockStart = currentStart;
    blockEnd = lines.length;
  }

  if (blockStart === -1) {
    return { options: [], cleanText: text };
  }

  const options: QuickReplyOption[] = lines
    .slice(blockStart, blockEnd)
    .map((line) => {
      const match = line.trim().match(OPTION_REGEX);
      return match ? { number: match[1], label: match[2].trim().replace(/\*+/g, "") } : null;
    })
    .filter((o): o is QuickReplyOption => o !== null && o !== undefined);

  const cleanLines = [...lines.slice(0, blockStart), ...lines.slice(blockEnd)];
  const cleanText = cleanLines.join("\n").replace(/\n{3,}/g, "\n\n").trim();

  return { options, cleanText };
}
