import { CHARACTER_GRADES, type Character, type CharacterGrade } from '../types';

export const GRADE_LABEL: Record<CharacterGrade, string> = {
  A: 'A급',
  'S-standard': 'S급(상시)',
  S: 'S급',
};

const GRADE_RANK: Record<CharacterGrade, number> = {
  A: 0,
  'S-standard': 1,
  S: 2,
};

/** 등급(A급 → S급(상시) → S급) 우선, 동일 등급 내에서는 order 오름차순 */
export function compareCharacter(a: Character, b: Character): number {
  return GRADE_RANK[a.grade] - GRADE_RANK[b.grade] || a.order - b.order;
}

/** 캐릭터 id → 표시 정렬 순위 맵 */
export function characterOrderMap(characters: Character[]): Map<string, number> {
  const sorted = [...characters].sort(compareCharacter);
  return new Map(sorted.map((c, i) => [c.id, i]));
}

export interface GradeGroup<T> {
  grade: CharacterGrade;
  label: string;
  items: T[];
}

/** 등급별로 분리하고 각 등급 내부를 정해진 순서로 정렬한다 */
export function groupByGrade<T>(items: T[], getChar: (item: T) => Character, includeEmpty = false): GradeGroup<T>[] {
  const byGrade = new Map<CharacterGrade, T[]>(CHARACTER_GRADES.map((g) => [g, []]));
  for (const item of items) {
    byGrade.get(getChar(item).grade)!.push(item);
  }
  const groups: GradeGroup<T>[] = [];
  for (const grade of CHARACTER_GRADES) {
    const list = byGrade.get(grade)!;
    if (!includeEmpty && list.length === 0) continue;
    list.sort((a, b) => compareCharacter(getChar(a), getChar(b)));
    groups.push({ grade, label: GRADE_LABEL[grade], items: list });
  }
  return groups;
}
