import { type ReactNode, useMemo } from 'react';
import type { GameData, Staff, Trend } from '../types';
import { groupByGrade } from '../logic/characters';
import { ResultCard } from './ResultCard';
import { LevelSelect } from './LevelSelect';
import { Portrait } from './Portrait';
import { isLevel, slots, usePersistentState } from '../persist';

interface Props {
  data: GameData;
  trend: Trend;
  popularity: number;
  maneki: boolean;
  settingsSection: ReactNode;
  /** 최적화 모드로 돌아가기 */
  onExit: () => void;
}

/** 빈 칸('') 또는 존재하는 id이면서 앞 칸과 겹치지 않는 값 */
const uniqueIdOf = (ids: string[]) => (v: unknown, i: number, arr: unknown[]) =>
  v === '' || (typeof v === 'string' && ids.includes(v) && arr.indexOf(v) === i);

export function ManualMode({ data, trend, popularity, maneki, settingsSection, onExit }: Props) {
  const { maxFoods, maxStaff, maxSkillLevel } = data.constants;
  const [foodIds, setFoodIds] = usePersistentState<string[]>(
    'manual.foodIds',
    () => Array(maxFoods).fill(''),
    slots(maxFoods, uniqueIdOf(data.foods.map((f) => f.id)), ''),
  );
  const [staffIds, setStaffIds] = usePersistentState<string[]>(
    'manual.staffIds',
    () => Array(maxStaff).fill(''),
    slots(maxStaff, uniqueIdOf(data.characters.map((c) => c.id)), ''),
  );
  const [levels, setLevels] = usePersistentState<number[]>(
    'manual.levels',
    () => Array(maxStaff).fill(maxSkillLevel),
    slots(maxStaff, isLevel(maxSkillLevel), maxSkillLevel),
  );

  const menu = useMemo(
    () => foodIds.filter(Boolean).map((id) => data.foods.find((f) => f.id === id)!),
    [foodIds, data],
  );
  const staff: Staff[] = useMemo(
    () =>
      staffIds
        .map((id, i) => ({ id, level: levels[i] }))
        .filter((s) => s.id)
        .map((s) => ({ character: data.characters.find((c) => c.id === s.id)!, level: s.level })),
    [staffIds, levels, data],
  );

  const charGroups = useMemo(() => groupByGrade(data.characters, (c) => c), [data]);
  const setAt = <T,>(arr: T[], i: number, v: T) => arr.map((x, j) => (j === i ? v : x));

  return (
    <>
      <aside className="panel inputs">
        {settingsSection}
        <section className="inputs-divider">
          <div className="section-head">
            <h2>메뉴</h2>
            <span className="count">
              {menu.length}/{maxFoods}
            </span>
          </div>
          <ul className="slot-list">
            {foodIds.map((id, i) => (
              <li key={i}>
                <span className="slot-no">{i + 1}</span>
                <select
                  value={id}
                  aria-label={`메뉴 ${i + 1}`}
                  onChange={(e) => setFoodIds(setAt(foodIds, i, e.target.value))}
                >
                  <option value="">— 비움 —</option>
                  {data.foods.map((f) => (
                    <option key={f.id} value={f.id} disabled={f.id !== id && foodIds.includes(f.id)}>
                      {f.name} ({f.tag} · {f.price})
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <div className="section-head">
            <h2>직원</h2>
            <span className="count">
              {staff.length}/{maxStaff}
            </span>
          </div>
          <ul className="char-grid staff-grid">
            {staffIds.map((id, i) => {
              const c = id ? data.characters.find((x) => x.id === id) : undefined;
              return (
                <li key={i} className={c ? `tile tile-${c.grade} on` : 'tile'}>
                  <div className="tile-check">
                    <Portrait id={id || undefined} name={c ? c.name : '+'} />
                    <span className="tile-name">{c ? c.name : `직원 ${i + 1}`}</span>
                    <select
                      className="tile-picker"
                      value={id}
                      aria-label={`직원 ${i + 1}`}
                      onChange={(e) => setStaffIds(setAt(staffIds, i, e.target.value))}
                    >
                      <option value="">— 비움 —</option>
                      {charGroups.map((g) => (
                        <optgroup key={g.grade} label={g.label}>
                          {g.items.map((ch) => (
                            <option key={ch.id} value={ch.id} disabled={ch.id !== id && staffIds.includes(ch.id)}>
                              {ch.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                  <LevelSelect
                    className="tile-lv"
                    max={maxSkillLevel}
                    value={levels[i]}
                    disabled={!id}
                    onChange={(v) => setLevels(setAt(levels, i, v))}
                    label={`직원 ${i + 1} 레벨`}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      </aside>

      <section className="results">
        <div className="results-head">
          <h2>계산 결과</h2>
          <button className="link-quiet meta" onClick={onExit}>
            최적화 모드로 돌아가기
          </button>
        </div>
        <ResultCard data={data} trend={trend} popularity={popularity} maneki={maneki} menu={menu} staff={staff} featured />
      </section>
    </>
  );
}
