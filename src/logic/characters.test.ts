import { describe, expect, it } from 'vitest';
import { loadGameData } from '../data/load';
import { compareCharacter, groupByGrade } from './characters';

const loaded = loadGameData();
if (!loaded.ok) throw new Error(JSON.stringify(loaded.errors));
const { characters } = loaded.data;

const portraitUrls = import.meta.glob<string>('../assets/portraits/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
const portraitIds = new Set(
  Object.keys(portraitUrls).map((path) => path.slice(path.lastIndexOf('/') + 1, -'.webp'.length)),
);

describe('캐릭터 등급별 분리·정렬 및 데이터 불변식', () => {
  it('S급, S급(상시), A급이 지정된 순서대로 분리되고 등급 내 order가 중복 없이 오름차순 정렬된다', () => {
    const groups = groupByGrade(characters, (c) => c);
    expect(groups.map((g) => g.label)).toEqual(['S급', 'S급(상시)', 'A급']);

    const total = groups.reduce((sum, g) => sum + g.items.length, 0);
    expect(total).toBe(characters.length);

    for (const g of groups) {
      const orders = g.items.map((c) => c.order);
      // 중복 없음 + 오름차순 + 1부터 연속
      expect(new Set(orders).size).toBe(orders.length);
      expect(orders).toEqual([...orders].sort((a, b) => a - b));
      expect(orders).toEqual(orders.map((_, i) => i + 1));
    }
  });

  it('전체 정렬(compareCharacter)도 S급 → S급(상시) → A급 및 order 순서를 따른다', () => {
    const groups = groupByGrade(characters, (c) => c);
    const expected = groups.flatMap((g) => g.items.map((c) => c.id));
    const sorted = [...characters].sort(compareCharacter).map((c) => c.id);
    expect(sorted).toEqual(expected);
  });

  it('모든 캐릭터 id에 대응하는 초상화 파일(src/assets/portraits/{id}.webp)이 존재한다', () => {
    const missing = characters.filter((c) => !portraitIds.has(c.id)).map((c) => c.id);
    expect(missing).toEqual([]);
  });
});
