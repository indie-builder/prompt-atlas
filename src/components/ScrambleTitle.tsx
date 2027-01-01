import { useEffect, useMemo, useRef, useState } from "react";
import type { UiLang } from "../lib/labels";

interface ScrambleTitleProps {
  text: string;
  lang: UiLang;
}

interface TitleChunk {
  id: string;
  word: string;
  leadingSpace: boolean;
}

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
const GLYPHS = ">_/#*+01";
const FRAME_MS = 60;
const COOLDOWN_MS = 500;
const ZH_CHUNKS: readonly string[] = ["面向", "软件开发", "的", "精选", "提示词"];

function tokenizeTitle(text: string, lang: UiLang): TitleChunk[] {
  const rawWords =
    lang === "zh"
      ? text === "面向软件开发的精选提示词"
        ? [...ZH_CHUNKS]
        : [text]
      : text.split(" ");
  const seen = new Map<string, number>();
  return rawWords.map((word, idx) => {
    const count = (seen.get(word) ?? 0) + 1;
    seen.set(word, count);
    return {
      id: `${lang}-${word}-${count}`,
      word,
      leadingSpace: lang === "en" && idx > 0,
    };
  });
}

function buildScrambleFrame(word: string, revealRatio: number, seed: number): string {
  const chars = Array.from(word);
  const revealCount = Math.floor(chars.length * revealRatio);
  return chars
    .map((ch, idx) => {
      if (idx < revealCount) return ch;
      const glyphIdx = Math.abs(seed + idx * 7) % GLYPHS.length;
      return GLYPHS.charAt(glyphIdx);
    })
    .join("");
}

export function ScrambleTitle({ text, lang }: ScrambleTitleProps) {
  const chunks = useMemo(() => tokenizeTitle(text, lang), [text, lang]);
  const [activeFx, setActiveFx] = useState<Record<string, string>>({});
  const timersRef = useRef<Map<string, number[]>>(new Map());
  const cooldownRef = useRef<Map<string, number>>(new Map());
  const seedRef = useRef<number>(1);

  useEffect(() => {
    const timersMap = timersRef.current;
    const cooldownMap = cooldownRef.current;
    const validIds = new Set(chunks.map((chunk) => chunk.id));
    timersMap.forEach((ids, key) => {
      if (!validIds.has(key)) {
        ids.forEach((id) => {
          window.clearTimeout(id);
        });
        timersMap.delete(key);
        cooldownMap.delete(key);
      }
    });
    setActiveFx({});
    return () => {
      timersMap.forEach((ids) => {
        ids.forEach((id) => {
          window.clearTimeout(id);
        });
      });
      timersMap.clear();
    };
  }, [chunks]);

  function handleWordEnter(
    chunkId: string,
    word: string,
    event: React.PointerEvent<HTMLSpanElement>,
  ) {
    if (event.pointerType !== "mouse") return;
    if (window.matchMedia(REDUCED_QUERY).matches) return;
    const now = performance.now();
    const last = cooldownRef.current.get(chunkId) ?? -Infinity;
    if (now - last < COOLDOWN_MS) return;
    cooldownRef.current.set(chunkId, now);

    const existing = timersRef.current.get(chunkId);
    if (existing) {
      existing.forEach((id) => {
        window.clearTimeout(id);
      });
    }

    const baseSeed = seedRef.current;
    seedRef.current += 5;

    setActiveFx((prev) => ({
      ...prev,
      [chunkId]: buildScrambleFrame(word, 0, baseSeed),
    }));

    const t1 = window.setTimeout(() => {
      setActiveFx((prev) => ({
        ...prev,
        [chunkId]: buildScrambleFrame(word, 0.35, baseSeed + 11),
      }));
    }, FRAME_MS);

    const t2 = window.setTimeout(() => {
      setActiveFx((prev) => ({
        ...prev,
        [chunkId]: buildScrambleFrame(word, 0.7, baseSeed + 23),
      }));
    }, FRAME_MS * 2);

    const t3 = window.setTimeout(() => {
      timersRef.current.delete(chunkId);
      setActiveFx((prev) => {
        if (!(chunkId in prev)) return prev;
        const next = { ...prev };
        delete next[chunkId];
        return next;
      });
    }, FRAME_MS * 3);

    timersRef.current.set(chunkId, [t1, t2, t3]);
  }

  return (
    <>
      {chunks.map((chunk) => {
        const fxText = activeFx[chunk.id];
        const scrambling = fxText !== undefined;
        return (
          <span key={chunk.id}>
            {chunk.leadingSpace ? " " : null}
            <span
              className="scramble-word"
              data-scrambling={scrambling ? "true" : "false"}
              onPointerEnter={(event) => handleWordEnter(chunk.id, chunk.word, event)}
            >
              <span className="scramble-word-sizer">{chunk.word}</span>
              {scrambling && (
                <span className="scramble-word-fx" aria-hidden="true">
                  {fxText}
                </span>
              )}
            </span>
          </span>
        );
      })}
    </>
  );
}
