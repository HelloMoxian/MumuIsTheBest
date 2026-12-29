import { useRef, useState } from "react";
import { LocalizedLines } from "../../shared/experience";
import { normalizeFormula, type AtomCounts, type ReactionCompound } from "../reaction-furnace/logic";
import { type FactorySettings, type Operation, INITIAL_SETTINGS, OPERATIONS, OPERATION_NOTES, LEVELS,
  adjustLevel, toggleOperation, missingOperations, requiredOperations, operationLabel } from "./conditions";

const operations = Object.keys(OPERATIONS) as Operation[];
const generalKeys = operations.filter(key => key !== "heat" && key !== "pressure");
const intro = ["水", "氯化钠", "二氧化碳", "D-葡萄糖", "蔗糖", "乳糖", "麦芽糖", "碳酸钙", "金刚石", "氨", "维生素C", "叶绿素a"];

type Props = {
  settings: FactorySettings;
  library: readonly ReactionCompound[];
  busy: boolean;
  goal?: ReactionCompound;
  idea?: ReactionCompound;
  missing: AtomCounts;
  completed: ReadonlySet<string>;
  excludeOrganic: boolean;
  onChange: (next: FactorySettings) => void;
};

function CompoundName({ item }: { item: ReactionCompound }) {
  return <span data-no-ui-translation><LocalizedLines zh={item.name} en={item.nameEnglish} /></span>;
}

function OperationList({ item, keys }: { item: ReactionCompound; keys: readonly Operation[] }) {
  return <>{keys.map((key, index) => (
    <span key={key}>{index > 0 && " + "}<span>{operationLabel(item, key)}</span></span>
  ))}</>;
}

function sceneOf(item: ReactionCompound) {
  return item.factory?.scene ?? OPERATIONS.lab;
}

function GoalPicker({ library, completed, excludeOrganic, onChange, busy }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("推荐");
  const [query, setQuery] = useState("");
  const search = normalizeFormula(query.trim()).toLowerCase();
  const items = open ? library.filter(item => !excludeOrganic || item.family !== "organic") : [];
  const scenes = [...new Set(items.map(sceneOf))];
  const visible = search ? items.filter(item =>
    [item.name, item.nameEnglish, item.sourceFormula, item.feature, ...requiredOperations(item).map(key => OPERATIONS[key])]
      .some(text => text.toLowerCase().includes(search)))
    : filter === "推荐" ? intro.flatMap(name => items.filter(item => item.name === name))
    : items.filter(item => sceneOf(item) === filter);
  return <>
    <button className="factory-pick" type="button" disabled={busy} onClick={() => {
      setOpen(true);
      setQuery("");
      setFilter("推荐");
      dialog.current?.showModal();
    }}>选目标</button>
    <dialog className="factory-picker" ref={dialog} aria-labelledby="factory-picker-title" onClose={() => setOpen(false)}>
      <header><h2 id="factory-picker-title">合成清单 · {items.length}</h2>
        <button type="button" onClick={() => dialog.current?.close()}>关闭</button></header>
      {open && <>
        <input type="search" aria-label="搜索物质" placeholder="搜名称、化学式或条件" value={query} onChange={event => setQuery(event.target.value)} />
        <nav aria-label="生活场景">
          {["推荐", ...scenes].map(scene => <button type="button" key={scene}
            aria-pressed={!search && scene === filter} onClick={() => { setQuery(""); setFilter(scene); }}>
            {scene}
          </button>)}
        </nav>
        <p>选好目标后，只合成这一种。{excludeOrganic && "已隐藏有机物。"}</p>
        <div className="factory-goals" key={filter + "/" + search}>
          {visible.map(item => <button type="button" key={item.id} disabled={busy || completed.has(item.id)}
            onClick={() => {
              onChange({ ...INITIAL_SETTINGS, goalId: item.id });
              dialog.current?.close();
            }}>
            <strong><CompoundName item={item} /> <b>{item.formula}</b></strong>
            <span>{item.feature}</span>
            <em>{completed.has(item.id) ? "✓ 已收藏" : <OperationList item={item} keys={requiredOperations(item)} />}</em>
          </button>)}
          {!visible.length && <p role="status">换个名字或化学式试试。</p>}
        </div>
      </>}
    </dialog>
  </>;
}

export function FactoryControls(props: Props) {
  const { goal, idea, settings, busy, completed, missing, onChange } = props;
  const done = goal && completed.has(goal.id);
  const focus = done ? undefined : goal ?? idea;
  const lastEnabled = settings.enabled.at(-1);
  const needed = focus ? missingOperations(focus, settings) : [];
  const toggle = (key: Operation) => {
    const checked = settings.enabled.includes(key);
    return <button type="button" className="factory-switch" key={key} data-operation={key} aria-pressed={checked}
      title={OPERATION_NOTES[key]} data-needed={needed.includes(key) || undefined} disabled={busy || (key === "ion" && !!goal)}
      onClick={() => onChange(toggleOperation(settings, key))}>
      <span aria-hidden="true">{checked ? "✓" : ""}</span>{OPERATIONS[key]}
    </button>;
  };
  return <section className="factory-controls" aria-label="合成条件">
    <header>
      <h2>合成条件</h2>
      <small>虚拟档位 · 不可照做</small>
      <div>
        <button type="button" disabled={busy || !settings.enabled.length}
          onClick={() => onChange({ ...INITIAL_SETTINGS, goalId: settings.goalId })}>清除条件</button>
        <GoalPicker {...props} />
      </div>
    </header>
    <div className="factory-hint" aria-live="polite">
      {focus ? <>
        <strong>{goal ? "目标" : "可以试试"} · <CompoundName item={focus} /> {focus.formula}</strong>
        {goal && Object.keys(missing).length > 0 && <span>还差 {Object.entries(missing).map(([symbol, n]) => symbol + " ×" + n).join("、")}</span>}
        {!!needed.length && <span>还需 {<OperationList item={focus} keys={needed} />}</span>}
        {!needed.length && <span>✓ 条件已满足</span>}
      </> : done ? <strong>✓ <CompoundName item={goal} /> 已收藏</strong>
        : <span>投放元素，再勾选条件。也可以先选目标。</span>}
      {goal && <button type="button" disabled={busy} onClick={() => onChange(INITIAL_SETTINGS)}>自由探索</button>}
    </div>
    <div className="factory-dials">
      {(["heat", "pressure"] as const).map(key => (
        <div key={key} className="factory-dial" data-active={settings.enabled.includes(key)}>
          {toggle(key)}
          <button type="button" aria-label={key === "heat" ? "降低温度" : "降低压力"}
            disabled={busy || settings[key] === LEVELS[key][0]} onClick={() => onChange(adjustLevel(settings, key, -1))}>−</button>
          <output>{settings[key]} {key === "heat" ? "°C" : "MPa"}</output>
          <button type="button" aria-label={key === "heat" ? "升高温度" : "升高压力"}
            disabled={busy || settings[key] === LEVELS[key].at(-1)} onClick={() => onChange(adjustLevel(settings, key, 1))}>+</button>
        </div>
      ))}
    </div>
    <div className="factory-switches">{generalKeys.map(toggle)}</div>
    <p className="factory-note" aria-live="polite">{lastEnabled ? OPERATION_NOTES[lastEnabled] : "金色虚线提示还需勾选或调整的条件。"}</p>
  </section>;
}
