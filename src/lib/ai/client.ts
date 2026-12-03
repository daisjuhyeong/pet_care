// Claude 연결. 두 가지 길이 있고, 화면 쪽은 어느 길인지 몰라도 된다.
//
//  1) claude.ai 아티팩트로 열었을 때: 보는 사람 본인의 Claude 계정으로 호출한다 (키 없음).
//     claude.ai 에 로그인돼 있으면 되고, 처음 호출할 때 claude.ai 가 허용 여부를 묻는다.
//  2) 로컬·GitHub Pages 로 열었을 때: Claude Console 에서 발급한 API 키를 설정 화면에 넣으면
//     브라우저에서 API 를 직접 부른다. 키가 이 브라우저에 저장되므로 시연용으로만 쓴다.
//
// 어느 쪽도 없으면 null — AI 기능은 숨기고 나머지(읽기·정리·일정·조회)는 그대로 동작한다.

/** 요청하는 모델 (비용을 줄이려고 Sonnet). 계정에서 쓸 수 없으면 아티팩트 쪽은 기본 등급 모델이 대신 답한다 */
export const AI_MODEL = 'claude-sonnet-5-5';

const KEY_STORAGE = 'pet-health-record/anthropic-api-key';

export type AiErrorCode = 'not_allowed' | 'rate_limited' | 'auth' | 'bad_reply' | 'refused' | 'cancelled' | 'failed';

export class AiError extends Error {
  code: AiErrorCode;
  constructor(code: AiErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export interface AiReply<T> {
  data: T;
  /** 실제로 답한 모델 (알 수 있을 때) */
  model: string;
}

export interface AiClient {
  kind: 'claude-account' | 'api-key';
  /** 화면에 보여 줄 연결 이름 */
  label: string;
  /** 사진을 함께 보낼 수 있는지 */
  canSendImages: boolean;
  askJson<T>(prompt: string, options?: { images?: Blob[]; signal?: AbortSignal }): Promise<AiReply<T>>;
}

/* ───────────── 답에서 JSON 꺼내기 ───────────── */

export function parseJsonReply<T>(text: string): T {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidates = [text, fenced?.[1] ?? ''];
  const first = text.search(/[{[]/);
  const last = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
  if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1));
  for (const candidate of candidates) {
    try {
      if (candidate.trim()) return JSON.parse(candidate) as T;
    } catch {
      // 다음 후보로
    }
  }
  throw new AiError('bad_reply', 'Claude의 답을 읽지 못했어요. 다시 시도해 주세요.');
}

/* ───────────── 1) claude.ai 아티팩트 ───────────── */

interface SampleResult {
  text: string;
  modelApplied?: string;
  modelTierApplied?: string;
}
type SampleFn = ((input: string, options?: Record<string, unknown>) => Promise<SampleResult>) & {
  limits?: () => Promise<{ images?: unknown }>;
};

const ARTIFACT_ERRORS: Record<string, [AiErrorCode, string]> = {
  not_granted: ['not_allowed', 'Claude 사용을 허용하지 않아 만들 수 없어요. 페이지를 새로 열고 허용하면 사용할 수 있어요.'],
  sampling_disabled: ['not_allowed', '이 계정에서는 Claude를 사용할 수 없어요.'],
  not_declared: ['not_allowed', '이 페이지에 Claude 사용 권한이 설정되어 있지 않아요.'],
  capability_disabled: ['not_allowed', '이 화면에서는 Claude를 사용할 수 없어요.'],
  rate_limited: ['rate_limited', 'Claude 사용 한도에 걸렸어요. 잠시 뒤에 다시 시도해 주세요.'],
  session_expired: ['auth', 'claude.ai 로그인이 만료됐어요. 다시 로그인해 주세요.'],
  refused: ['refused', 'Claude가 이 요청에는 답하지 않았어요.'],
  cancelled: ['cancelled', '취소했어요.'],
  images_unavailable: ['failed', '이 화면에서는 사진을 Claude에 보낼 수 없어요.'],
  image_rejected: ['failed', '이 사진은 Claude에 보낼 수 없어요. 다른 사진으로 시도해 주세요.'],
};

async function connectArtifact(): Promise<AiClient | null> {
  const host = (window as unknown as { claude?: { use?: (name: string) => Promise<unknown> } }).claude;
  if (!host?.use) return null;
  let sample: SampleFn | null = null;
  try {
    sample = (await host.use('sample')) as SampleFn | null;
  } catch {
    sample = null;
  }
  if (!sample) return null;
  const limits = await sample.limits?.().catch(() => null);

  return {
    kind: 'claude-account',
    label: '내 Claude 계정',
    canSendImages: !!limits?.images,
    async askJson<T>(prompt: string, options?: { images?: Blob[]; signal?: AbortSignal }) {
      try {
        const result = await sample(prompt, {
          model: AI_MODEL,
          modelTier: 'default',
          ...(options?.images?.length ? { images: options.images } : {}),
          ...(options?.signal ? { signal: options.signal } : {}),
        });
        const model = result.modelApplied ?? `Claude (${result.modelTierApplied ?? 'default'} 등급)`;
        return { data: parseJsonReply<T>(result.text), model };
      } catch (error) {
        if (error instanceof AiError) throw error;
        const code = (error as { code?: string })?.code ?? '';
        const [mapped, message] = ARTIFACT_ERRORS[code] ?? ['failed', 'Claude 호출에 실패했어요. 잠시 뒤에 다시 시도해 주세요.'];
        throw new AiError(mapped, message);
      }
    },
  };
}

/* ───────────── 2) API 키 (로컬 실행용) ───────────── */

/** claude.ai 아티팩트 안에서는 외부로 나가는 요청이 막혀 있어 API 키 방식을 쓸 수 없다 */
export const isInsideClaude = () => typeof (window as unknown as { claude?: unknown }).claude !== 'undefined';

export function loadApiKey(): string {
  try {
    return localStorage.getItem(KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function saveApiKey(key: string): void {
  try {
    if (key.trim()) localStorage.setItem(KEY_STORAGE, key.trim());
    else localStorage.removeItem(KEY_STORAGE);
  } catch {
    // 저장소를 쓸 수 없으면 이번 화면에서만 연결되지 않는다
  }
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function connectApiKey(key: string): AiClient {
  return {
    kind: 'api-key',
    label: 'API 키',
    canSendImages: true,
    async askJson<T>(prompt: string, options?: { images?: Blob[]; signal?: AbortSignal }) {
      const content: unknown[] = [];
      for (const image of options?.images ?? []) {
        content.push({ type: 'image', source: { type: 'base64', media_type: image.type || 'image/jpeg', data: await blobToBase64(image) } });
      }
      content.push({ type: 'text', text: prompt });

      let response: Response;
      try {
        response = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          signal: options?.signal,
          headers: {
            'content-type': 'application/json',
            'x-api-key': key,
            'anthropic-version': '2023-06-01',
            // 브라우저에서 직접 부르기 위한 헤더. 키가 브라우저에 노출되므로 시연용으로만 쓴다.
            'anthropic-dangerous-direct-browser-access': 'true',
          },
          body: JSON.stringify({ model: AI_MODEL, max_tokens: 3000, messages: [{ role: 'user', content }] }),
        });
      } catch (error) {
        if ((error as { name?: string })?.name === 'AbortError') throw new AiError('cancelled', '취소했어요.');
        throw new AiError('failed', 'Claude API에 연결하지 못했어요. 네트워크를 확인해 주세요.');
      }
      if (response.status === 401 || response.status === 403) throw new AiError('auth', 'API 키가 올바르지 않아요. 설정에서 키를 확인해 주세요.');
      if (response.status === 429) throw new AiError('rate_limited', 'API 사용 한도에 걸렸어요. 잠시 뒤에 다시 시도해 주세요.');
      if (!response.ok) {
        const detail = await response.json().then((b) => (b as { error?: { message?: string } })?.error?.message ?? '').catch(() => '');
        throw new AiError('failed', `Claude API 오류 (${response.status})${detail ? `: ${detail}` : ''}`);
      }
      const body = (await response.json()) as { model?: string; content?: { type: string; text?: string }[] };
      const text = (body.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('');
      return { data: parseJsonReply<T>(text), model: body.model ?? AI_MODEL };
    },
  };
}

/* ───────────── 연결 ───────────── */

export async function connectAi(): Promise<AiClient | null> {
  const viaClaude = await connectArtifact();
  if (viaClaude) return viaClaude;
  if (isInsideClaude()) return null;
  const key = loadApiKey();
  return key ? connectApiKey(key) : null;
}
