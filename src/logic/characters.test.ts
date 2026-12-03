import { describe, expect, it } from 'vitest';
import { loadGameData } from '../data/load';
import { compareCharacter, groupByGrade } from './characters';

const loaded = loadGameData();
if (!loaded.ok) throw new Error(JSON.stringify(loaded.errors));
const { characters } = loaded.data;

describe('캐릭터 등급별 분리 및 정렬', () => {
  it('A급, S급(상시), S급이 지정된 순서대로 분리·정렬된다', () => {
    const groups = groupByGrade(characters, (c) => c);
    expect(groups.map((g) => g.label)).toEqual(['A급', 'S급(상시)', 'S급']);
    expect(groups[0].items.map((c) => c.name)).toEqual(['민트', '아들러', '에드가', '하니엘', '우미츠키', '스키아']);
    expect(groups[1].items.map((c) => c.name)).toEqual(['사키리', '다포딜', '백장', '치즈']);
    expect(groups[2].items.map((c) => c.name)).toEqual(['나나리', '라크리모사', '신쿠', '일로이', '링코', '아카네 린']);
  });

  it('전체 정렬(compareCharacter)도 A급 → S급(상시) → S급 순서를 따른다', () => {
    const sorted = [...characters].sort(compareCharacter).map((c) => c.name);
    expect(sorted).toEqual([
      '민트',
      '아들러',
      '에드가',
      '하니엘',
      '우미츠키',
      '스키아',
      '사키리',
      '다포딜',
      '백장',
      '치즈',
      '나나리',
      '라크리모사',
      '신쿠',
      '일로이',
      '링코',
      '아카네 린',
    ]);
  });
});
