// 아프다는 신호 (기본 안내). AI 연결 없이도 보여 주는 고정 내용이다.
// 개·고양이에게서 일반적으로 알려진 통증·이상 신호를 보호자가 관찰할 수 있는 행동으로 적었다.
// 진단 기준이 아니며, 해당 신호가 보이면 수의사와 상담하라는 안내까지만 한다.

import type { Pet } from '../types';

export interface SignItem {
  title: string;
  detail: string;
}

const DOG: SignItem[] = [
  { title: '걸음이 달라져요', detail: '다리를 절거나 한쪽 다리를 들고 있고, 계단·점프·산책을 피해요.' },
  { title: '덜 움직여요', detail: '평소 좋아하던 놀이에 반응이 줄고 누워 있는 시간이 길어져요.' },
  { title: '만지면 싫어해요', detail: '특정 부위를 만지면 피하거나 몸을 움찔하고, 으르렁거릴 때도 있어요.' },
  { title: '한 곳을 계속 핥아요', detail: '같은 부위를 반복해서 핥거나 깨물어요.' },
  { title: '먹는 양이 줄어요', detail: '사료나 간식을 남기고 물 마시는 양이 달라져요.' },
  { title: '숨·소리·자세가 달라져요', detail: '가만히 있어도 헐떡이거나 떨고, 낑낑거리거나 등을 웅크려요.' },
];

const CAT: SignItem[] = [
  { title: '숨어서 나오지 않아요', detail: '평소보다 오래 숨어 있고 사람을 피해요.' },
  { title: '그루밍이 달라져요', detail: '털 손질을 덜 해서 부스스해지거나, 반대로 한 곳만 지나치게 핥아요.' },
  { title: '높은 곳에 오르지 않아요', detail: '캣타워나 소파에 뛰어오르기를 망설이거나 그만둬요.' },
  { title: '화장실 습관이 바뀌어요', detail: '화장실 밖에 실수하거나, 자주 들락거리고 오래 앉아 있어요.' },
  { title: '먹는 양이 줄어요', detail: '고양이는 하루 넘게 거의 먹지 않으면 병원에 상담하는 편이 좋아요.' },
  { title: '표정·자세가 달라져요', detail: '눈을 가늘게 뜨고 웅크려 있으며, 만지면 싫어하거나 공격적으로 변해요.' },
];

const EMERGENCY_COMMON = [
  '숨쉬기 힘들어하거나 호흡이 매우 빨라요',
  '경련을 하거나 쓰러지고, 불러도 반응이 둔해요',
  '구토·설사가 반복되거나 피가 섞여 있어요',
  '잇몸이 창백하거나 푸르스름해요',
];

const EMERGENCY_BY_SPECIES: Record<Pet['species'], string[]> = {
  dog: ['배가 갑자기 부풀고 헛구역질만 계속해요'],
  cat: ['입을 벌리고 숨을 쉬어요', '화장실에서 힘만 주고 소변이 나오지 않아요 (특히 수컷)'],
};

export const painSigns = (species: Pet['species']): SignItem[] => (species === 'cat' ? CAT : DOG);

export const emergencySigns = (species: Pet['species']): string[] => [...EMERGENCY_BY_SPECIES[species], ...EMERGENCY_COMMON];
