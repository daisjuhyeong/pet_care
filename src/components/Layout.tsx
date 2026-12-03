import type { ReactNode } from 'react';
import type { Pet } from '../types';

interface Props {
  route: string;
  pets: Pet[];
  pet: Pet;
  aiStatus: 'checking' | 'ready' | 'none';
  aiLabel?: string;
  onSelectPet: (petId: string) => void;
  children: ReactNode;
}

const NAV = [
  { path: '/', label: '홈', match: (r: string) => r === '/' },
  { path: '/records', label: '건강 기록', match: (r: string) => r.startsWith('/records') || r === '/add' || r === '/review' },
  { path: '/schedule', label: '관리 일정', match: (r: string) => r.startsWith('/schedule') },
  { path: '/ask', label: '기록 조회', match: (r: string) => r === '/ask' },
  { path: '/claude', label: 'Claude 연결', match: (r: string) => r === '/claude' },
];

export function Layout({ route, pets, pet, aiStatus, aiLabel, onSelectPet, children }: Props) {
  return (
    <div className="shell">
      <aside className="sidebar">
        <a className="brand" href="#/">
          <span className="brand-mark" aria-hidden="true">
            ✚
          </span>
          <span>
            <strong>반려동물 건강 기록</strong>
            <small>진료 기록에서 일상 관리까지</small>
          </span>
        </a>
        <nav aria-label="주요 메뉴">
          {NAV.map((item) => (
            <a key={item.path} href={`#${item.path}`} className={item.match(route) ? 'nav-item active' : 'nav-item'}>
              {item.label}
              {item.path === '/claude' && aiStatus !== 'checking' && (
                <span className={aiStatus === 'ready' ? 'soon on' : 'soon'} title={aiStatus === 'ready' ? aiLabel : undefined}>
                  {aiStatus === 'ready' ? '연결됨' : '미연결'}
                </span>
              )}
            </a>
          ))}
        </nav>
        <p className="sidebar-note">
          <strong>Working prototype</strong>
          기록은 이 브라우저에만 저장돼요.
        </p>
      </aside>

      <div className="main">
        <header className="topbar">
          <label className="pet-switch">
            <span className="pet-emoji" aria-hidden="true">
              {pet.emoji}
            </span>
            <span className="sr-only">반려동물 선택</span>
            <select value={pet.id} onChange={(e) => onSelectPet(e.target.value)}>
              {pets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <span className="topbar-note">지금 보고 있는 아이: <strong>{pet.name}</strong></span>
        </header>
        <main className="content">{children}</main>
        <footer className="footnote">진단·처방을 대신하지 않아요. 기록 정리와 보호자의 일상 관리를 돕습니다.</footer>
      </div>
    </div>
  );
}
