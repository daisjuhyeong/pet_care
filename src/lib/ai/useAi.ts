import { useCallback, useEffect, useState } from 'react';
import { connectAi, type AiClient } from './client';

export interface AiState {
  /** checking: 연결 확인 중 / ready: 사용 가능 / none: 연결 없음 */
  status: 'checking' | 'ready' | 'none';
  client: AiClient | null;
}

/** 앱이 열릴 때 Claude 연결을 확인한다. API 키를 바꾼 뒤에는 reconnect 를 부른다 */
export function useAi(): AiState & { reconnect: () => void } {
  const [state, setState] = useState<AiState>({ status: 'checking', client: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    setState({ status: 'checking', client: null });
    connectAi()
      .then((client) => alive && setState({ status: client ? 'ready' : 'none', client }))
      .catch(() => alive && setState({ status: 'none', client: null }));
    return () => {
      alive = false;
    };
  }, [version]);

  const reconnect = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reconnect };
}
