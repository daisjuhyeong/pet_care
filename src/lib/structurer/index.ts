// 2단계: 읽은 원문(RawDocument) → 항목별로 정리한 문서(StructuredDoc)
// 정리 방법을 바꿔 끼울 수 있도록 한 곳에서 고른다.

import type { RawDocument, StructuredDoc } from '../../types';
import { structureWithEndpoint } from './llm';
import { structureRaw } from './ruleBased';

export { emptyDoc } from './ruleBased';
export { FIELDS, FIELD_BY_KEY, GROUPS } from './schema';

const endpoint = (import.meta.env?.VITE_STRUCTURER_ENDPOINT as string | undefined) || '';

export async function structure(raw: RawDocument): Promise<StructuredDoc> {
  if (endpoint) return structureWithEndpoint(endpoint, raw);
  return structureRaw(raw);
}
