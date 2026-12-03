// 1단계: 문서 선택. 사진·PDF 올리기 / 직접 입력 / 예제 문서 — 세 가지 입구를 나란히 둔다.

import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Stepper } from '../components/Stepper';
import type { AiState } from '../lib/ai/useAi';
import { emptyRaw, readFile, readText, type ReadProgress } from '../lib/reader';
import { inlineBlob } from '../lib/inline';
import { ocrAvailable } from '../lib/reader/ocr';
import { emptyDoc, structure } from '../lib/structurer';
import { defaultTitle } from '../lib/summary';
import type { Draft, Pet, RawDocument } from '../types';

interface Props {
  pet: Pet;
  ai: AiState;
  onReady: (draft: Draft) => void;
}

export function AddPage({ pet, ai, onReady }: Props) {
  // 글자 인식 엔진이 함께 배포돼 있으면 이 기기에서 읽고, 없으면(claude.ai 아티팩트) Claude가 사진을 읽는다
  const [localOcr, setLocalOcr] = useState(true);
  useEffect(() => {
    let alive = true;
    void ocrAvailable().then((ok) => alive && setLocalOcr(ok));
    return () => {
      alive = false;
    };
  }, []);
  const [busy, setBusy] = useState<ReadProgress | null>(null);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [pasted, setPasted] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const finish = async (raw: RawDocument) => {
    setBusy({ message: '항목별로 정리하는 중' });
    const doc = await structure(raw);
    onReady({ title: defaultTitle(doc, pet.name), doc, raw });
  };

  const run = async (job: () => Promise<RawDocument>) => {
    setError('');
    try {
      await finish(await job());
    } catch (e) {
      setError(e instanceof Error ? e.message : '문서를 읽지 못했어요. 다시 시도해 주세요.');
    } finally {
      setBusy(null);
    }
  };

  const handleFile = (file: File | undefined) => {
    if (!file || busy) return;
    setBusy({ message: '문서를 여는 중' });
    void run(() => readFile(file, setBusy, ai.client));
  };

  const handleSample = (name: string, type: string) => {
    if (busy) return;
    setBusy({ message: '예제 문서를 가져오는 중' });
    void run(async () => {
      // 한 파일 HTML 판에서는 예제 문서도 HTML 안에 들어 있다
      let blob = await inlineBlob(`sample-${name}`, type);
      if (!blob) {
        const response = await fetch(new URL(`samples/${name}`, document.baseURI));
        if (!response.ok) throw new Error('예제 문서를 가져오지 못했어요.');
        blob = await response.blob();
      }
      return readFile(new File([blob], name, { type }), setBusy, ai.client);
    });
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files[0]);
  };

  return (
    <>
      <p className="eyebrow">HEALTH RECORD</p>
      <h1>{pet.name}의 진료 기록</h1>
      <p className="lead">진단서를 올리면 내용을 읽어 항목별로 정리해요. 저장 전에 원문과 대조해 확인합니다.</p>
      <Stepper current={1} />

      {error && (
        <p className="banner warn" role="alert">
          {error}
        </p>
      )}

      <div className="grid-2">
        <section className="card">
          <h2>진료 문서를 올려 주세요</h2>
          <div
            className={`dropzone${dragging ? ' over' : ''}${busy ? ' busy' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            {busy ? (
              <div className="progress" role="status" aria-live="polite">
                <p>
                  {busy.message}
                  {typeof busy.ratio === 'number' ? ` ${Math.round(busy.ratio * 100)}%` : '…'}
                </p>
                <div className="bar">
                  <span style={{ width: `${Math.round((busy.ratio ?? 0.08) * 100)}%` }} />
                </div>
              </div>
            ) : (
              <>
                <p className="dropzone-title">{localOcr ? '사진 또는 PDF 선택' : '사진 선택'}</p>
                <p className="muted">진단서 · JPG, PNG{localOcr ? ', PDF' : ''}</p>
                <button type="button" className="btn primary" onClick={() => inputRef.current?.click()}>
                  파일 선택
                </button>
                <p className="muted small">여기로 끌어다 놓아도 돼요</p>
              </>
            )}
            <input
              ref={inputRef}
              type="file"
              accept={localOcr ? 'image/*,application/pdf,.pdf' : 'image/*'}
              hidden
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
          <p className="muted small" id="read-note">
            {localOcr
              ? '문서는 이 기기 안에서 읽어요. 사진이 외부 서버로 전송되지 않습니다.'
              : '이 화면에서는 사진을 Claude가 읽어요. 올린 사진은 내 Claude 계정으로 전송되며, 문서에 적힌 보호자 이름·주소도 함께 전송됩니다. PDF는 읽지 못해요.'}
          </p>
        </section>

        <div className="stack">
          <section className="card">
            <h2>먼저 예제로 체험하기</h2>
            <p className="muted">실제 의료 정보가 없는 가상 진단서로 읽기·정리 과정을 볼 수 있어요.</p>
            <div className="btn-row">
              <button type="button" className="btn" disabled={!!busy} onClick={() => handleSample('sample-diagnosis.png', 'image/png')}>
                예제 진단서 (사진)
              </button>
              {localOcr && (
                <button type="button" className="btn" disabled={!!busy} onClick={() => handleSample('sample-diagnosis.pdf', 'application/pdf')}>
                  예제 진단서 (PDF)
                </button>
              )}
            </div>
            <div className="btn-row">
              <button type="button" className="btn" disabled={!!busy} onClick={() => handleSample('sample-medguide.png', 'image/png')}>
                예제 복약안내문 (사진)
              </button>
            </div>
            <p className="muted small sample-note">복약 정보까지 적힌 문서예요. 아래는 1회 용량 칸이 비어 있는 다른 날짜의 문서입니다.</p>
            <div className="btn-row">
              <button type="button" className="btn" disabled={!!busy} onClick={() => handleSample('sample-diagnosis-no-dose.png', 'image/png')}>
                용량이 빠진 예제 (사진)
              </button>
            </div>
          </section>

          <section className="card">
            <h2>문서가 없어도 괜찮아요</h2>
            <p className="muted">병원에서 들은 내용을 직접 적거나, 문서의 글을 붙여넣으면 항목별로 나눠 드려요.</p>
            <textarea
              rows={3}
              placeholder={'예) 병명: 외이염\n진단 연월일: 2026년 11월 28일'}
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
            />
            <div className="btn-row">
              <button type="button" className="btn" disabled={!!busy || !pasted.trim()} onClick={() => void run(async () => readText(pasted))}>
                붙여넣은 글 정리하기
              </button>
              <button
                type="button"
                className="btn"
                disabled={!!busy}
                onClick={() => {
                  const doc = emptyDoc('manual');
                  onReady({ title: defaultTitle(doc, pet.name), doc, raw: emptyRaw() });
                }}
              >
                빈 양식에 직접 입력
              </button>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
