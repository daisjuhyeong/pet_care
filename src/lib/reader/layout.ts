// 읽어 낸 낱말을 "줄(Row)" 단위로 정리한다. 줄은 원문 대조와 항목 정리의 기본 단위다.
//  - PDF 글자 조각: 세로 위치가 겹치는 조각을 한 줄로 모으고 왼쪽부터 잇는다 (rowsFromWords)
//  - OCR 결과: 엔진이 묶어 준 줄을 그대로 쓴다 (rowsFromLines)
//  - 붙여넣은 글: 줄바꿈 기준 (rowsFromText)

import type { BBox, Row, Word } from '../../types';

/** 표 테두리가 글자로 잘못 읽힌 것들 */
const NOISE = /^[|│┃ㅣ_=~`'".,·\-–—[\]{}]+$/;

function unionBox(a: BBox, b: BBox): BBox {
  return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
}

function makeRow(index: number, page: number, words: Word[]): Row {
  let text = '';
  const wordStarts: number[] = [];
  for (const w of words) {
    if (text) text += ' ';
    wordStarts.push(text.length);
    text += w.text;
  }
  const boxes = words.map((w) => w.bbox).filter((b): b is BBox => !!b);
  const bbox = boxes.length ? boxes.reduce(unionBox) : undefined;
  return { index, page, text, wordStarts, words, bbox };
}

/**
 * 위치 정보가 있는 낱말들 → 줄.
 * @param glueGap 이 값(글자 높이 대비 비율)보다 가까운 조각은 띄어쓰기 없이 붙인다 (PDF 텍스트 조각용)
 */
export function rowsFromWords(words: Word[], page: number, startIndex: number, glueGap = 0): Row[] {
  const usable = words.filter((w) => w.bbox && w.text.trim() && !NOISE.test(w.text.trim()));
  const sorted = [...usable].sort((a, b) => a.bbox!.y0 + a.bbox!.y1 - (b.bbox!.y0 + b.bbox!.y1));

  const bands: { y0: number; y1: number; words: Word[] }[] = [];
  for (const w of sorted) {
    const b = w.bbox!;
    const center = (b.y0 + b.y1) / 2;
    const height = b.y1 - b.y0;
    // 최근 줄들 중에서 세로로 가장 많이 겹치는 줄을 찾는다
    let best = -1;
    let bestOverlap = 0;
    for (let i = bands.length - 1; i >= Math.max(0, bands.length - 4); i -= 1) {
      const band = bands[i];
      const overlap = Math.min(b.y1, band.y1) - Math.max(b.y0, band.y0);
      const ratio = overlap / Math.max(1, Math.min(height, band.y1 - band.y0));
      const centerInside = center > band.y0 && center < band.y1;
      if ((ratio >= 0.5 || centerInside) && ratio > bestOverlap) {
        best = i;
        bestOverlap = ratio;
      }
    }
    if (best === -1) {
      bands.push({ y0: b.y0, y1: b.y1, words: [w] });
    } else {
      const band = bands[best];
      const n = band.words.length;
      // 줄의 세로 범위는 낱말들의 평균으로 유지 (큰 글자 하나에 끌려가지 않도록)
      band.y0 = (band.y0 * n + b.y0) / (n + 1);
      band.y1 = (band.y1 * n + b.y1) / (n + 1);
      band.words.push(w);
    }
  }

  bands.sort((a, b) => a.y0 + a.y1 - (b.y0 + b.y1));

  return bands.map((band, i) => {
    const ordered = [...band.words].sort((a, b) => a.bbox!.x0 - b.bbox!.x0);
    const merged = glueGap > 0 ? glueFragments(ordered, glueGap) : ordered;
    return makeRow(startIndex + i, page, merged);
  });
}

/** PDF 텍스트는 한 낱말이 여러 조각으로 나뉘어 있을 수 있어, 바짝 붙은 조각은 하나로 합친다 */
function glueFragments(words: Word[], glueGap: number): Word[] {
  const out: Word[] = [];
  for (const w of words) {
    const prev = out[out.length - 1];
    if (prev?.bbox && w.bbox) {
      const height = Math.max(1, prev.bbox.y1 - prev.bbox.y0);
      const gap = w.bbox.x0 - prev.bbox.x1;
      if (gap < height * glueGap && !/\s$/.test(prev.text) && !/^\s/.test(w.text)) {
        out[out.length - 1] = { text: prev.text + w.text, bbox: unionBox(prev.bbox, w.bbox) };
        continue;
      }
    }
    out.push({ ...w, text: w.text.trim() });
  }
  return out.filter((w) => w.text);
}

/** OCR 엔진이 이미 줄 단위로 묶어 준 결과 → 줄. (엔진의 줄 구분이 기울어진 사진에 더 강하다) */
export function rowsFromLines(lines: { words: Word[]; bbox?: BBox }[], page: number, startIndex: number): Row[] {
  const rows: Row[] = [];
  const ordered = [...lines].sort((a, b) => (a.bbox?.y0 ?? 0) + (a.bbox?.y1 ?? 0) - ((b.bbox?.y0 ?? 0) + (b.bbox?.y1 ?? 0)));
  for (const line of ordered) {
    const words = line.words.filter((w) => w.text.trim() && !NOISE.test(w.text.trim()));
    if (!words.length) continue;
    const row = makeRow(startIndex + rows.length, page, words);
    if (line.bbox) row.bbox = line.bbox;
    rows.push(row);
  }
  return rows;
}

/** 위치 정보가 없는 글(붙여넣기 등) → 줄 */
export function rowsFromText(text: string): Row[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/\t/g, ' ').trim())
    .filter((line) => line.length > 0)
    .map((line, i) =>
      makeRow(
        i,
        0,
        line.split(/\s+/).map((t) => ({ text: t })),
      ),
    );
}
