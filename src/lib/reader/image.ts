// 이미지 준비: OCR용 캔버스 만들기, 화면·저장용 축소 이미지 만들기

import type { PageImage } from '../../types';
import { cleanForOcr } from './preprocess';

const OCR_MIN_LONG_SIDE = 2000; // 작은 사진은 키워야 글자를 잘 읽는다
const OCR_MAX_LONG_SIDE = 2800;
const PREVIEW_MAX_WIDTH = 1100; // 브라우저 저장 공간을 아끼기 위한 축소 크기

export async function fileToCanvas(file: Blob): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('이 이미지 형식은 열 수 없어요. JPG 또는 PNG 사진으로 다시 올려 주세요.');
  }
  const longSide = Math.max(bitmap.width, bitmap.height);
  let scale = 1;
  if (longSide < OCR_MIN_LONG_SIDE) scale = OCR_MIN_LONG_SIDE / longSide;
  if (longSide > OCR_MAX_LONG_SIDE) scale = OCR_MAX_LONG_SIDE / longSide;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

/** 좌표 기준(width/height)은 원본 캔버스 크기 그대로 두고, 그림만 줄여서 담는다 */
export function canvasToPageImage(canvas: HTMLCanvasElement): PageImage {
  const scale = Math.min(1, PREVIEW_MAX_WIDTH / canvas.width);
  const small = document.createElement('canvas');
  small.width = Math.round(canvas.width * scale);
  small.height = Math.round(canvas.height * scale);
  const ctx = small.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, small.width, small.height);
  return { dataUrl: small.toDataURL('image/jpeg', 0.82), width: canvas.width, height: canvas.height };
}

/** 글자 인식 전용 복사본: 조명을 보정하고 표 선을 지운 흑백 그림 (preprocess.ts 참고) */
export function prepareForOcr(source: HTMLCanvasElement): HTMLCanvasElement {
  const { width: W, height: H } = source;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0);
  const image = ctx.getImageData(0, 0, W, H);
  const px = image.data;

  const luma = new Uint8Array(W * H);
  for (let i = 0, j = 0; i < luma.length; i += 1, j += 4) {
    luma[i] = (px[j] * 299 + px[j + 1] * 587 + px[j + 2] * 114) / 1000;
  }
  const cleaned = cleanForOcr(luma, W, H);
  for (let i = 0, j = 0; i < cleaned.length; i += 1, j += 4) {
    px[j] = cleaned[i];
    px[j + 1] = cleaned[i];
    px[j + 2] = cleaned[i];
    px[j + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
