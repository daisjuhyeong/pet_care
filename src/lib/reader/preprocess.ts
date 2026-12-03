// OCR 전처리 (화면에는 원본을 보여 주고, 글자 인식에만 이 결과를 쓴다).
//
//  1) 조명 보정: 주변 종이 밝기로 나눠 그림자·책상 배경을 걷어 낸다.
//  2) 표 선 지우기: 진단서는 표 서식이라 선이 남아 있으면 OCR 엔진이 칸 안의 글자를 통째로 건너뛴다.
//     글자 획보다 훨씬 긴 "잉크의 연속"을 선으로 보고 지운다. 손으로 찍어 조금 기울어진 사진도 견디도록
//     위아래(좌우) 몇 픽셀의 어긋남을 허용한다.
//
// 캔버스에 의존하지 않는 순수 함수라 Node 에서도 시험할 수 있다.

const SKEW_TOLERANCE = 3; // 선이 이만큼(px) 어긋나도 한 줄로 본다 → 약 3° 기울기까지 대응

/** 주변 종이 밝기 추정: 격자 칸마다 "밝은 쪽 픽셀"의 평균을 구하고 이웃 칸과 고르게 한다 */
function estimateBackground(luma: Uint8Array, W: number, H: number): { grid: Float32Array; gw: number; gh: number; cell: number } {
  const cell = Math.max(16, Math.round(Math.max(W, H) / 64));
  const gw = Math.ceil(W / cell);
  const gh = Math.ceil(H / cell);
  const raw = new Float32Array(gw * gh);

  for (let gy = 0; gy < gh; gy += 1) {
    for (let gx = 0; gx < gw; gx += 1) {
      const x0 = gx * cell;
      const y0 = gy * cell;
      const x1 = Math.min(W, x0 + cell);
      const y1 = Math.min(H, y0 + cell);
      let sum = 0;
      let n = 0;
      for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) {
        sum += luma[y * W + x];
        n += 1;
      }
      const mean = sum / Math.max(1, n);
      let brightSum = 0;
      let brightN = 0;
      for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) {
        const v = luma[y * W + x];
        if (v >= mean) {
          brightSum += v;
          brightN += 1;
        }
      }
      raw[gy * gw + gx] = brightN ? brightSum / brightN : mean;
    }
  }

  const grid = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy += 1) {
    for (let gx = 0; gx < gw; gx += 1) {
      let sum = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const yy = gy + dy;
        const xx = gx + dx;
        if (yy < 0 || yy >= gh || xx < 0 || xx >= gw) continue;
        sum += raw[yy * gw + xx];
        n += 1;
      }
      grid[gy * gw + gx] = sum / n;
    }
  }
  return { grid, gw, gh, cell };
}

/** 가로 방향으로 minRun 이상 이어진 잉크를 찾아 mask 에 표시한다. (세로 선은 가로·세로를 바꿔 호출) */
function markLongRuns(ink: Uint8Array, W: number, H: number, minRun: number, mask: Uint8Array, transposed: boolean): void {
  const at = transposed ? (x: number, y: number) => x * W + y : (x: number, y: number) => y * W + x;
  const w = transposed ? H : W;
  const h = transposed ? W : H;
  for (let y = 0; y < h; y += 1) {
    let run = 0;
    for (let x = 0; x <= w; x += 1) {
      let dark = false;
      if (x < w) {
        for (let d = -SKEW_TOLERANCE; d <= SKEW_TOLERANCE && !dark; d += 1) {
          const yy = y + d;
          if (yy >= 0 && yy < h && ink[at(x, yy)]) dark = true;
        }
      }
      if (dark) {
        run += 1;
      } else {
        if (run >= minRun) for (let k = x - run; k < x; k += 1) mask[at(k, y)] = 1;
        run = 0;
      }
    }
  }
}

/**
 * @param luma 밝기(0~255) 배열, 길이 W*H
 * @returns 조명을 보정하고 표 선을 지운 밝기 배열
 */
export function cleanForOcr(luma: Uint8Array, W: number, H: number): Uint8Array {
  const { grid, gw, gh, cell } = estimateBackground(luma, W, H);
  const out = new Uint8Array(W * H);
  const ink = new Uint8Array(W * H);

  for (let y = 0; y < H; y += 1) {
    const fy = Math.min(gh - 1, Math.max(0, (y + 0.5) / cell - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(gh - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < W; x += 1) {
      const fx = Math.min(gw - 1, Math.max(0, (x + 0.5) / cell - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(gw - 1, x0 + 1);
      const tx = fx - x0;
      const bg =
        (grid[y0 * gw + x0] * (1 - tx) + grid[y0 * gw + x1] * tx) * (1 - ty) +
        (grid[y1 * gw + x0] * (1 - tx) + grid[y1 * gw + x1] * tx) * ty;
      const ratio = luma[y * W + x] / Math.max(1, bg);
      const i = y * W + x;
      if (ratio < 0.75) ink[i] = 1;
      // 종이(비율 0.95 이상)는 흰색, 진한 잉크(0.35 이하)는 검정이 되도록 대비를 편다
      out[i] = Math.max(0, Math.min(255, Math.round(((ratio - 0.35) / 0.6) * 255)));
    }
  }

  const minRun = Math.round(Math.max(W, H) * 0.06);
  const mask = new Uint8Array(W * H);
  markLongRuns(ink, W, H, minRun, mask, false);
  markLongRuns(ink, W, H, minRun, mask, true);

  let marked = 0;
  for (let i = 0; i < mask.length; i += 1) marked += mask[i];
  // 선으로 본 영역이 지나치게 넓으면 잘못 판단한 것이므로 선 지우기는 건너뛴다
  if (marked > W * H * 0.2) return out;

  for (let i = 0; i < mask.length; i += 1) if (mask[i]) out[i] = 255;
  return out;
}
