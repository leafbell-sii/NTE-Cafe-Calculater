import { useMemo, useState } from 'react';
import type { GameData, Staff, Trend } from '../types';
import { optimize } from '../logic/optimize';
import { groupByGrade } from '../logic/characters';
import { ResultCard } from './ResultCard';
import { LevelSelect } from './LevelSelect';
import { Portrait } from './Portrait';
import { idMap, isLevel, usePersistentState } from '../persist';

interface Props {
  data: GameData;
  trend: Trend;
  popularity: number;
  maneki: boolean;
}

const INITIAL = 5;
const STEP = 10;

export function OptimizeMode({ data, trend, popularity, maneki }: Props) {
  const max = data.constants.maxSkillLevel;
  const ids = data.characters.map((c) => c.id);
  const [owned, setOwned] = usePersistentState<Record<string, boolean>>(
    'optimize.owned',
    () => Object.fromEntries(ids.map((id) => [id, true])),
    idMap(ids, (v): v is boolean => typeof v === 'boolean', true),
  );
  const [levels, setLevels] = usePersistentState<Record<string, number>>(
    'optimize.levels',
    () => Object.fromEntries(ids.map((id) => [id, max])),
    idMap(ids, isLevel(max), max),
  );
  const [shown, setShown] = useState(INITIAL);

  const staff: Staff[] = useMemo(
    () => data.characters.filter((c) => owned[c.id]).map((c) => ({ character: c, level: levels[c.id] })),
    [data, owned, levels],
  );

  // 입력이 바뀌면 처음 5개로 되돌림
  const inputKey = `${trend.id}|${popularity}|${maneki}|${staff.map((s) => `${s.character.id}:${s.level}`).join(',')}`;
  const [lastKey, setLastKey] = useState(inputKey);
  if (lastKey !== inputKey) {
    setLastKey(inputKey);
    setShown(INITIAL);
  }

  // 표시 개수 + 다음 「더 보기」 분량 (SPEC 6.2)
  const k = shown + STEP;
  const { groups, stats } = useMemo(
    () =>
      optimize({
        foods: data.foods,
        ingredients: data.ingredients,
        sortBy: 'net',
        owned: staff,
        trend,
        popularity,
        maneki,
        constants: data.constants,
        k,
      }),
    [data, staff, trend, popularity, maneki, k],
  );
  const visible = groups.slice(0, shown);
  const ownedCount = staff.length;
  const metaText = `${
    ownedCount > data.constants.maxStaff
      ? `${ownedCount}명 중 ${data.constants.maxStaff}명 선택`
      : `보유 ${ownedCount}명 전원 배치`
  } · ${stats.elapsedMs.toFixed(0)}ms`;

  const charGroups = useMemo(() => groupByGrade(data.characters, (c) => c), [data]);
  const setAll = (v: boolean) => setOwned(Object.fromEntries(data.characters.map((c) => [c.id, v])));

  return (
    <>
      <aside className="panel inputs">
        <section>
          <div className="section-head">
            <h2>
              보유 캐릭터{' '}
              <span className="count">
                {ownedCount}/{data.characters.length}
              </span>
            </h2>
            <div className="row-actions">
              <button className="chip-btn" onClick={() => setAll(true)}>
                전체 선택
              </button>
              <button className="chip-btn" onClick={() => setAll(false)}>
                전체 해제
              </button>
            </div>
          </div>
          <div className="grade-groups">
            {charGroups.map((g) => (
              <div key={g.grade} className="grade-group">
                <h3 className={`grade-head grade-${g.grade}`}>{g.label}</h3>
                <ul className="char-grid">
                  {g.items.map((c) => {
                    const on = !!owned[c.id];
                    return (
                      <li key={c.id} className={on ? 'tile on' : 'tile'}>
                        <label className="tile-check" title={[c.skillName, ...c.skillText].join('\n')}>
                          <input
                            type="checkbox"
                            className="sr-only"
                            checked={on}
                            onChange={(e) => setOwned({ ...owned, [c.id]: e.target.checked })}
                          />
                          <Portrait id={c.id} name={c.name} />
                          <span className="tile-name">{c.name}</span>
                        </label>
                        <LevelSelect
                          className="tile-lv"
                          max={max}
                          value={levels[c.id]}
                          disabled={!on}
                          onChange={(v) => setLevels({ ...levels, [c.id]: v })}
                          label={`${c.name} 레벨`}
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </aside>

      <section className="results" aria-live="polite">
        {visible.length === 0 ? (
          <p className="empty">결과가 없습니다.</p>
        ) : (
          <ol className="result-list">
            {visible.map((g, i) => (
              <ResultCard
                key={`${g.menuIdx.join('-')}|${g.score}`}
                data={data}
                trend={trend}
                popularity={popularity}
                maneki={maneki}
                sortBy="net"
                rank={g.rank}
                meta={i === 0 ? metaText : undefined}
                menu={g.menu}
                staff={g.staff}
                alternatives={g.alternatives}
                featured={i === 0}
                collapsible={i > 0}
                base={i > 0 ? groups[0] : undefined}
              />
            ))}
          </ol>
        )}
        {groups.length > shown && (
          <button className="more-btn" onClick={() => setShown(shown + STEP)}>
            더 보기 (+{Math.min(STEP, groups.length - shown)})
          </button>
        )}
      </section>
    </>
  );
}
