import type { PromptBlock, PromptItem } from "../types/prompt";
import {
  formatPublishDate,
  getItemDescription,
  getItemTitle,
  getPrimaryItemMeta,
  getPrimaryMomentKey,
  splitTemplateSegments,
  type TemplateSegmentKind,
  type UiLang,
} from "./labels";

interface ExportSpecimenOptions {
  item: PromptItem;
  block: PromptBlock | null;
  variableValues: Readonly<Record<string, string>>;
  uiLang: UiLang;
  activePairTitle: string | null;
}

interface StyledChunk {
  text: string;
  kind: TemplateSegmentKind;
  filled: boolean;
}

interface ThemePalette {
  isDark: boolean;
  bgCanvas: string;
  bgSurface: string;
  bgRecessed: string;
  plateBarBg: string;
  textStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  divider: string;
  hairlineStrong: string;
  accentBlue: string;
  varEmptyBg: string;
  varEmptyText: string;
  varFilledBg: string;
  varFilledText: string;
  syntaxTag: string;
  syntaxHeading: string;
  syntaxCmd: string;
}

const LOGICAL_WIDTH = 920;
const SCALE = 2;
const OUTER_PAD_X = 44;
const OUTER_PAD_TOP = 54;
const OUTER_PAD_BOTTOM = 44;
const CARD_PAD = 32;
const PLATE_PAD_X = 22;
const PLATE_PAD_Y = 20;
const PLATE_BAR_H = 40;
const CODE_LINE_HEIGHT = 24;
const MAX_CODE_LINES = 34;

const SANS_STACK =
  '"Albert Sans", -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
const MONO_STACK =
  '"SF Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", monospace';

const MOMENT_COLORS_LIGHT: Readonly<Record<string, string>> = {
  "on-kickoff": "#6366f1",
  "on-design-fork": "#d97706",
  "on-implement": "#3b82f6",
  "on-ui-build": "#e11d48",
  "on-large-diff": "#059669",
  "on-bug-caught": "#ea580c",
  "on-slow-app": "#0891b2",
  "on-media-craft": "#7c3aed",
  "on-new-resource": "#0284c7",
  "on-periodic-audit": "#64748b",
  guides: "#64748b",
};

const MOMENT_COLORS_DARK: Readonly<Record<string, string>> = {
  "on-kickoff": "#818cf8",
  "on-design-fork": "#f59e0b",
  "on-implement": "#60a5fa",
  "on-ui-build": "#fb7185",
  "on-large-diff": "#34d399",
  "on-bug-caught": "#fb923c",
  "on-slow-app": "#22d3ee",
  "on-media-craft": "#a78bfa",
  "on-new-resource": "#38bdf8",
  "on-periodic-audit": "#94a3b8",
  guides: "#94a3b8",
};

function readPalette(): ThemePalette {
  const root = document.documentElement;
  const styles = getComputedStyle(root);
  const isDark = root.dataset.theme === "dark";
  const token = (name: string, fallback: string) => {
    const val = styles.getPropertyValue(name).trim();
    return val.length > 0 ? val : fallback;
  };
  return {
    isDark,
    bgCanvas: token("--bg-canvas", isDark ? "#181a1f" : "#f7f9fc"),
    bgSurface: token("--bg-surface", isDark ? "#20232a" : "#ffffff"),
    bgRecessed: token("--bg-recessed", isDark ? "#161920" : "#f4f7fb"),
    plateBarBg: token(
      "--plate-bar-bg",
      isDark ? "rgba(255, 255, 255, 0.03)" : "rgba(255, 255, 255, 0.62)",
    ),
    textStrong: token("--text-strong", isDark ? "#f8fafc" : "#1e2024"),
    textPrimary: token("--text-primary", isDark ? "#e2e8f0" : "#454952"),
    textSecondary: token("--text-secondary", isDark ? "#b4becc" : "#5a606c"),
    textMuted: token("--text-muted", isDark ? "#94a0b2" : "#6c7380"),
    divider: token("--divider", isDark ? "#2e333e" : "#e6ebf2"),
    hairlineStrong: token("--hairline-strong", isDark ? "#3c4250" : "#d5dde8"),
    accentBlue: token("--accent-blue", isDark ? "#60a5fa" : "#3b82f6"),
    varEmptyBg: token("--var-empty-bg", isDark ? "rgba(245,190,80,0.16)" : "rgba(180,120,20,0.1)"),
    varEmptyText: token("--var-empty-text", isDark ? "#f5c976" : "#8a5a0a"),
    varFilledBg: token("--var-filled-bg", isDark ? "rgba(96,165,250,0.18)" : "rgba(37,99,235,0.1)"),
    varFilledText: token("--var-filled-text", isDark ? "#93c5fd" : "#1d4ed8"),
    syntaxTag: token("--syntax-tag", isDark ? "#7dd3fc" : "#3b6ea5"),
    syntaxHeading: token("--syntax-heading", isDark ? "#a5b4fc" : "#435585"),
    syntaxCmd: token("--syntax-cmd", isDark ? "#60a5fa" : "#0284c7"),
  };
}

function segmentGraphemes(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(text), (part) => part.segment);
  }
  return Array.from(text);
}

function tokenizeForWrap(text: string): string[] {
  const parts: string[] = [];
  const wordOrOther = /[A-Za-z0-9_./:@#?-]+|\s+|[^\sA-Za-z0-9_./:@#?-]/g;
  for (const match of text.matchAll(wordOrOther)) {
    parts.push(match[0]);
  }
  return parts;
}

function wrapPlainText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const lines: string[] = [];
  const tokens = tokenizeForWrap(text);
  let current = "";

  function pushLine(line: string) {
    if (lines.length < maxLines) {
      lines.push(line);
    }
  }

  for (const token of tokens) {
    if (lines.length >= maxLines) break;
    const candidate = current + token;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current.trim().length > 0) {
      pushLine(current.trimEnd());
      current = "";
      if (lines.length >= maxLines) break;
    }
    if (token.trim().length === 0) continue;
    if (ctx.measureText(token).width <= maxWidth) {
      current = token;
      continue;
    }
    for (const grapheme of segmentGraphemes(token)) {
      if (lines.length >= maxLines) break;
      if (ctx.measureText(current + grapheme).width > maxWidth && current.length > 0) {
        pushLine(current);
        current = grapheme;
      } else {
        current += grapheme;
      }
    }
  }
  if (current.trim().length > 0 && lines.length < maxLines) {
    pushLine(current.trimEnd());
  }
  return lines;
}

function wrapStyledLines(
  ctx: CanvasRenderingContext2D,
  template: string,
  variableValues: Readonly<Record<string, string>>,
  maxWidth: number,
): StyledChunk[][] {
  const segments = splitTemplateSegments(template, variableValues);
  const rawLines: StyledChunk[][] = [[]];

  segments.forEach((segment) => {
    const pieces = segment.value.split("\n");
    pieces.forEach((piece, pieceIdx) => {
      if (pieceIdx > 0) {
        rawLines.push([]);
      }
      if (piece.length > 0) {
        const target = rawLines[rawLines.length - 1];
        if (target) {
          target.push({
            text: piece,
            kind: segment.kind,
            filled: Boolean(segment.filled),
          });
        }
      }
    });
  });

  const wrapped: StyledChunk[][] = [];

  for (const rawLine of rawLines) {
    if (rawLine.length === 0) {
      wrapped.push([]);
      continue;
    }
    let currentLine: StyledChunk[] = [];
    let currentWidth = 0;

    for (const chunk of rawLine) {
      const tokens =
        chunk.kind === "variable" || chunk.kind === "tag" || chunk.kind === "command"
          ? [chunk.text]
          : tokenizeForWrap(chunk.text);
      for (const token of tokens) {
        const extraPad = chunk.kind === "variable" ? 8 : 0;
        const tokenWidth = ctx.measureText(token).width + extraPad;
        if (currentWidth + tokenWidth <= maxWidth) {
          currentLine.push({ text: token, kind: chunk.kind, filled: chunk.filled });
          currentWidth += tokenWidth;
          continue;
        }
        if (currentLine.length > 0) {
          wrapped.push(currentLine);
          currentLine = [];
          currentWidth = 0;
          if (token.trim().length === 0) {
            continue;
          }
        }
        if (tokenWidth <= maxWidth) {
          currentLine.push({ text: token, kind: chunk.kind, filled: chunk.filled });
          currentWidth = tokenWidth;
          continue;
        }
        let partBuf = "";
        for (const grapheme of segmentGraphemes(token)) {
          const nextW = ctx.measureText(partBuf + grapheme).width + extraPad;
          if (nextW > maxWidth && partBuf.length > 0) {
            wrapped.push([{ text: partBuf, kind: chunk.kind, filled: chunk.filled }]);
            partBuf = grapheme;
          } else {
            partBuf += grapheme;
          }
        }
        if (partBuf.length > 0) {
          currentLine.push({ text: partBuf, kind: chunk.kind, filled: chunk.filled });
          currentWidth = ctx.measureText(partBuf).width + extraPad;
        }
      }
    }
    wrapped.push(currentLine);
  }

  return wrapped;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

function loadAvatarImage(src: string | null): Promise<HTMLImageElement | null> {
  if (!src || typeof Image === "undefined") return Promise.resolve(null);
  return new Promise((resolveImage) => {
    const img = new Image();
    const timer = window.setTimeout(() => {
      resolveImage(null);
    }, 2500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolveImage(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolveImage(null);
    };
    img.src = src;
  });
}

function drawSubtleRainHeader(ctx: CanvasRenderingContext2D, width: number, isDark: boolean): void {
  const chars = "0123456789ABCDEFabcdef/+*#<>-:=.{}[]";
  const seeded = (i: number, s: number) => {
    const v = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  ctx.save();
  ctx.font = `400 11px ${MONO_STACK}`;
  ctx.textBaseline = "top";
  const colCount = Math.floor(width / 24);
  for (let col = 0; col < colCount; col += 1) {
    if (seeded(col, 1) < 0.34) continue;
    const x = col * 24 + 10;
    const accentBlue = seeded(col, 29) < 0.48;
    const headRow = Math.floor(seeded(col, 4) * 6);
    for (let o = 0; o <= 4; o += 1) {
      const row = headRow - o;
      if (row < 0 || row > 4) continue;
      const ch = chars.charAt(Math.floor(seeded(col * 31 + row, 5) * chars.length));
      const fade = (1 - o / 5) * (1 - row / 5.5);
      const alpha = accentBlue ? (isDark ? 0.3 : 0.24) * fade : (isDark ? 0.14 : 0.11) * fade;
      ctx.fillStyle = accentBlue
        ? isDark
          ? `rgba(147, 197, 253, ${alpha.toFixed(3)})`
          : `rgba(59, 130, 246, ${alpha.toFixed(3)})`
        : isDark
          ? `rgba(248, 250, 252, ${alpha.toFixed(3)})`
          : `rgba(30, 32, 36, ${alpha.toFixed(3)})`;
      ctx.fillText(ch, x, 10 + row * 18);
    }
  }
  ctx.restore();
}

export async function exportSpecimenPng({
  item,
  block,
  variableValues,
  uiLang,
  activePairTitle,
}: ExportSpecimenOptions): Promise<boolean> {
  if (typeof document !== "undefined" && document.fonts) {
    await document.fonts.ready;
  }

  const palette = readPalette();
  const cardWidth = LOGICAL_WIDTH - OUTER_PAD_X * 2;
  const contentWidth = cardWidth - CARD_PAD * 2;
  const codeWidth = contentWidth - PLATE_PAD_X * 2;

  const measureCanvas = document.createElement("canvas");
  const measureCtx = measureCanvas.getContext("2d");
  if (!measureCtx) return false;

  const titleText = getItemTitle(item, uiLang);
  const counterpartTitle = getItemTitle(item, uiLang === "zh" ? "en" : "zh");
  const descText = getItemDescription(item, uiLang);

  measureCtx.font = `600 26px ${SANS_STACK}`;
  const titleLines = wrapPlainText(measureCtx, titleText, contentWidth, 3);

  measureCtx.font = `400 15px ${SANS_STACK}`;
  const subTitleLines =
    counterpartTitle !== titleText
      ? wrapPlainText(measureCtx, counterpartTitle, contentWidth, 2)
      : [];
  const descLines = wrapPlainText(measureCtx, descText, contentWidth, 3);

  measureCtx.font = `400 13.5px ${MONO_STACK}`;
  const sourceText = block ? block.content : item.bodyMarkdown;
  const allCodeLines = wrapStyledLines(measureCtx, sourceText, variableValues, codeWidth);
  const hiddenLineCount = Math.max(0, allCodeLines.length - MAX_CODE_LINES);
  const visibleCodeLines = allCodeLines.slice(0, MAX_CODE_LINES);

  const metaRowHeight = 24;
  const titleBlockHeight = titleLines.length * 34;
  const subTitleHeight = subTitleLines.length > 0 ? 6 + subTitleLines.length * 22 : 0;
  const descBlockHeight = descLines.length > 0 ? 12 + descLines.length * 23 : 0;
  const continuationHeight = hiddenLineCount > 0 ? 28 : 0;
  const plateBodyHeight =
    PLATE_PAD_Y * 2 + Math.max(1, visibleCodeLines.length) * CODE_LINE_HEIGHT + continuationHeight;
  const plateTotalHeight = PLATE_BAR_H + plateBodyHeight;
  const footerHeight = 34;

  const cardHeight =
    CARD_PAD +
    metaRowHeight +
    14 +
    titleBlockHeight +
    subTitleHeight +
    descBlockHeight +
    22 +
    plateTotalHeight +
    22 +
    footerHeight +
    CARD_PAD -
    8;

  const totalHeight = Math.ceil(OUTER_PAD_TOP + cardHeight + OUTER_PAD_BOTTOM);

  const canvas = document.createElement("canvas");
  canvas.width = LOGICAL_WIDTH * SCALE;
  canvas.height = totalHeight * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;

  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = "top";

  ctx.fillStyle = palette.bgCanvas;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, totalHeight);

  const glow = ctx.createRadialGradient(
    LOGICAL_WIDTH * 0.5,
    -20,
    20,
    LOGICAL_WIDTH * 0.5,
    40,
    LOGICAL_WIDTH * 0.65,
  );
  glow.addColorStop(0, palette.isDark ? "rgba(96, 165, 250, 0.14)" : "rgba(59, 130, 246, 0.09)");
  glow.addColorStop(1, "rgba(59, 130, 246, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, 240);

  drawSubtleRainHeader(ctx, LOGICAL_WIDTH, palette.isDark);

  const cardX = OUTER_PAD_X;
  const cardY = OUTER_PAD_TOP;

  ctx.save();
  ctx.shadowColor = palette.isDark ? "rgba(0, 0, 0, 0.45)" : "rgba(15, 23, 42, 0.08)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, 16);
  ctx.fillStyle = palette.bgSurface;
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, 16);
  ctx.strokeStyle = palette.isDark ? "rgba(255, 255, 255, 0.09)" : "rgba(15, 23, 42, 0.08)";
  ctx.lineWidth = 1;
  ctx.stroke();

  if (palette.isDark) {
    ctx.beginPath();
    ctx.moveTo(cardX + 16, cardY + 0.5);
    ctx.lineTo(cardX + cardWidth - 16, cardY + 0.5);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.stroke();
  }

  let cursorY = cardY + CARD_PAD;
  const textX = cardX + CARD_PAD;

  const momentKey = getPrimaryMomentKey(item);
  const dotColor =
    (palette.isDark ? MOMENT_COLORS_DARK[momentKey] : MOMENT_COLORS_LIGHT[momentKey]) ??
    (palette.isDark ? "#94a3b8" : "#64748b");
  const momentLabel = getPrimaryItemMeta(item, uiLang);
  const publishDate = formatPublishDate(item.publishedAt);

  ctx.beginPath();
  ctx.arc(textX + 4, cursorY + 10, 4, 0, Math.PI * 2);
  ctx.fillStyle = dotColor;
  ctx.fill();

  ctx.font = `500 13.5px ${SANS_STACK}`;
  ctx.fillStyle = palette.textSecondary;
  const metaParts = [momentLabel];
  if (publishDate) metaParts.push(publishDate);
  if (activePairTitle) metaParts.push(activePairTitle);
  ctx.fillText(metaParts.join("   "), textX + 16, cursorY + 3);

  ctx.font = `600 13.5px ${MONO_STACK}`;
  ctx.fillStyle = palette.textMuted;
  const brandLabel = ">_ Prompt Atlas";
  const brandW = ctx.measureText(brandLabel).width;
  ctx.fillText(brandLabel, cardX + cardWidth - CARD_PAD - brandW, cursorY + 3);

  cursorY += metaRowHeight + 14;

  ctx.font = `600 26px ${SANS_STACK}`;
  ctx.fillStyle = palette.textStrong;
  titleLines.forEach((line) => {
    ctx.fillText(line, textX, cursorY);
    cursorY += 34;
  });

  if (subTitleLines.length > 0) {
    cursorY += 6;
    ctx.font = `400 15px ${SANS_STACK}`;
    ctx.fillStyle = palette.textMuted;
    subTitleLines.forEach((line) => {
      ctx.fillText(line, textX, cursorY);
      cursorY += 22;
    });
  }

  if (descLines.length > 0) {
    cursorY += 12;
    ctx.font = `400 15px ${SANS_STACK}`;
    ctx.fillStyle = palette.textSecondary;
    descLines.forEach((line) => {
      ctx.fillText(line, textX, cursorY);
      cursorY += 23;
    });
  }

  cursorY += 22;

  const plateX = textX;
  const plateY = cursorY;

  ctx.save();
  drawRoundedRect(ctx, plateX, plateY, contentWidth, plateTotalHeight, 10);
  ctx.fillStyle = palette.bgRecessed;
  ctx.fill();
  ctx.clip();

  ctx.fillStyle = palette.plateBarBg;
  ctx.fillRect(plateX, plateY, contentWidth, PLATE_BAR_H);

  ctx.beginPath();
  ctx.moveTo(plateX, plateY + PLATE_BAR_H - 0.5);
  ctx.lineTo(plateX + contentWidth, plateY + PLATE_BAR_H - 0.5);
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.font = `500 13px ${SANS_STACK}`;
  ctx.fillStyle = palette.textMuted;
  const langBadge = block
    ? block.language === "en"
      ? "English Prompt"
      : "中文提示词"
    : uiLang === "en"
      ? "Guide"
      : "参考指南";
  ctx.fillText(langBadge, plateX + PLATE_PAD_X, plateY + 12);

  let codeY = plateY + PLATE_BAR_H + PLATE_PAD_Y;
  ctx.font = `400 13.5px ${MONO_STACK}`;

  visibleCodeLines.forEach((lineChunks) => {
    let chunkX = plateX + PLATE_PAD_X;
    lineChunks.forEach((chunk) => {
      if (chunk.kind === "variable") {
        ctx.font = `500 13.5px ${MONO_STACK}`;
        const textW = ctx.measureText(chunk.text).width;
        drawRoundedRect(ctx, chunkX, codeY - 2, textW + 8, 20, 4);
        ctx.fillStyle = chunk.filled ? palette.varFilledBg : palette.varEmptyBg;
        ctx.fill();
        ctx.fillStyle = chunk.filled ? palette.varFilledText : palette.varEmptyText;
        ctx.fillText(chunk.text, chunkX + 4, codeY);
        chunkX += textW + 8;
        ctx.font = `400 13.5px ${MONO_STACK}`;
        return;
      }
      if (chunk.kind === "heading") {
        ctx.font = `500 13.5px ${MONO_STACK}`;
        ctx.fillStyle = palette.syntaxHeading;
      } else if (chunk.kind === "tag") {
        ctx.font = `400 13.5px ${MONO_STACK}`;
        ctx.fillStyle = palette.syntaxTag;
      } else if (chunk.kind === "command") {
        ctx.font = `400 13.5px ${MONO_STACK}`;
        ctx.fillStyle = palette.syntaxCmd;
      } else {
        ctx.font = `400 13.5px ${MONO_STACK}`;
        ctx.fillStyle = palette.textPrimary;
      }
      ctx.fillText(chunk.text, chunkX, codeY);
      chunkX += ctx.measureText(chunk.text).width;
    });
    codeY += CODE_LINE_HEIGHT;
  });

  if (hiddenLineCount > 0) {
    ctx.font = `500 13px ${SANS_STACK}`;
    ctx.fillStyle = palette.textMuted;
    const moreText =
      uiLang === "en" ? `… +${hiddenLineCount} more lines` : `… +${hiddenLineCount} 行未展开`;
    ctx.fillText(moreText, plateX + PLATE_PAD_X, codeY + 6);
  }

  ctx.restore();

  drawRoundedRect(ctx, plateX, plateY, contentWidth, plateTotalHeight, 10);
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1;
  ctx.stroke();

  const primarySource = item.sources[0] ?? null;
  const avatarImage = await loadAvatarImage(primarySource?.authorAvatar ?? null);

  const footerY = plateY + plateTotalHeight + 24;
  let footerTextX = textX;
  if (avatarImage) {
    const avatarSize = 22;
    const avatarRadius = avatarSize / 2;
    const cx = textX + avatarRadius;
    const cy = footerY + 7;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, avatarRadius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(avatarImage, cx - avatarRadius, cy - avatarRadius, avatarSize, avatarSize);
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, avatarRadius, 0, Math.PI * 2);
    ctx.strokeStyle = palette.hairlineStrong;
    ctx.lineWidth = 1;
    ctx.stroke();

    footerTextX = textX + avatarSize + 8;
  }

  ctx.font = `400 13px ${MONO_STACK}`;
  ctx.fillStyle = palette.textMuted;
  const primaryAuthor = primarySource ? `@${primarySource.authorHandle}` : null;
  const footerLeft = primaryAuthor
    ? `prompt-atlas-xi.vercel.app · ${primaryAuthor}`
    : "prompt-atlas-xi.vercel.app";
  ctx.fillText(footerLeft, footerTextX, footerY);

  const footerRight = uiLang === "en" ? "Prompt Atlas" : "提示词图谱";
  const rightW = ctx.measureText(footerRight).width;
  ctx.fillText(footerRight, cardX + cardWidth - CARD_PAD - rightW, footerY);

  const blob = await new Promise<Blob | null>((resolveBlob) => {
    canvas.toBlob((result) => resolveBlob(result), "image/png");
  });
  if (!blob) return false;

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = `${item.slug}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);
  return true;
}
