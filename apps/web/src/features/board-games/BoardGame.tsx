import { useEffect, useRef, useState } from "react";
import { GameTopBar } from "../../shared/GameTopBar";
import { useGameFullscreen } from "../../shared/useGameFullscreen";
import { useGlobalMusicPanel } from "../../shared/audio/music-panel";
import Board, { hopMs, Token } from "./Board";
import { names, titles, type Game, type Position } from "./position";
import { countGo, goAI, KOMI, markGroup, newGo, pass, playGo } from "./go";
import { chessAI, chessTargets, newChess, owner, playChess } from "./xiangqi";
import { arrived, jumpAI, jumpPaths, newJumps, playJump } from "./jumps";
import "./boards.css";

const instructions = {
  go: [
    "黑先白后，点交叉处落子。相连的同色棋子共用上下左右的空点，这些空点叫气。围住最后一口气就能提子。",
    "不能下在没有气又提不到子的位置，也不能让棋盘重复。双方连续停一手后，点选要移除的死子，再确认结果。",
    "局中方块表示估计的地盘，空白处暂不计分。终局按中国数子法，活子加围空，共有空点平分，白方加 7.5 目。提子不重复加分。",
  ],
  xiangqi: [
    "红方先走。点自己的棋子，再点亮起的圆点或圈住的对方棋子。将死或困住对方就赢了。",
    "车走直线。炮平时像车，吃子时中间要隔一颗棋。马走日，不能被蹩腿。相走田，不能过河或被堵住中心。",
    "将帅在九宫里走直线一步，不能照面。士在九宫里斜走一步。兵卒向前一步，过河后也能往左右走。被将军时要先解围。",
  ],
  "chinese-checkers": [
    "按 1、2、3 号轮流走。把自己的 10 颗棋子全部送进对面同号的三角营地就赢了。",
    "点自己的棋子，再点一个亮起的空位。可以走到旁边，也可以越过紧挨的一颗棋子，落到直线另一侧的空位。",
    "一次可以连续跳好几次。直接选择最后的落点，棋子会沿途跳过去。被跳过的棋子留在原处。",
  ],
};
const hints = {
  go: "点交叉处落子，围住对方就能提子",
  xiangqi: "点自己的棋子，再选亮起的落点",
  "chinese-checkers": "跳进对面同号的三角营地",
};
const opening = (game: Game, size: number) =>
  game === "go" ? newGo(size) : game === "xiangqi" ? newChess() : newJumps();

function Badge({ game, seat }: { game: Game; seat: number }) {
  return (
    <svg className="bg-badge" viewBox="-21 -21 42 42" aria-hidden="true" data-no-ui-translation>
      <Token game={game} piece={game === "xiangqi" ? seat * 10 + 1 : seat} />
    </svg>
  );
}

export default function BoardGame({ game }: { game: Game }) {
  const go = game === "go",
    jumps = game === "chinese-checkers";
  const root = useRef<HTMLDivElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const full = useGameFullscreen(root),
    music = useGlobalMusicPanel();
  const [modal, setModal] = useState<"help" | "restart" | null>(null);
  const [size, setSize] = useState(19);
  const [bots, setBots] = useState(jumps ? [false, true, true] : [false, true]);
  const [history, setHistory] = useState(() => [opening(game, 19)]);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [estimate, setEstimate] = useState(false);
  const [dead, setDead] = useState(new Set<number>());
  const [selected, setSelected] = useState(-1);
  const [notice, setNotice] = useState("");
  const state = history.at(-1)!,
    { turn, cells, move, review, result } = state;
  const seats = names[game],
    humanCount = bots.filter((b) => !b).length;
  const thinking = playing && bots[turn - 1] && !result && !review;
  const waiting = hidden || blocked || paused || !!modal;
  const active = playing && !thinking && !waiting && !busy && !result;
  const score = go && (estimate || review || result) ? countGo(cells, dead, !!(review || result)) : undefined;
  const targets =
    selected === -1 ? [] : jumps ? [...jumpPaths(state, selected).keys()] : chessTargets(state, selected);
  const status =
    result ||
    (review
      ? "确认死子"
      : paused
        ? "已暂停"
        : seats[turn - 1] + (thinking ? " AI 思考中" : state.check ? "被将军了" : go ? "落子" : "走棋"));
  function turnHint() {
    if (paused) return "准备好就继续吧";
    if (result) return "这盘棋下完啦";
    if (notice) return notice;
    if (review) return "点棋子标记死子，再点取消";
    if (state.check) return "先保护自己的将帅";
    if (selected >= 0) return targets.length ? "点亮起的位置，再点原棋子可取消" : "这颗走不了，换一颗吧";
    if (move?.path.length === 0) return seats[2 - turn] + "停了一手";
    if (move?.taken.length) return `刚刚${go ? "提" : "吃"}了 ${move.taken.length} 颗棋子`;
    return hints[game];
  }

  function reset(n = size) {
    setHistory([opening(game, n)]);
    setSelected(-1);
    setNotice("");
    setDead(new Set());
    setBusy(false);
    setPaused(false);
    setEstimate(false);
    setPlaying(false);
  }
  function commit(next: Position) {
    setHistory((h) => [...h, next]);
    setSelected(-1);
    setNotice("");
    if (jumps && next.move?.path.length && !matchMedia("(prefers-reduced-motion: reduce)").matches) setBusy(true);
  }
  function act(p: number) {
    if (!active) return;
    setNotice("");
    if (review) {
      if (!cells[p]) setNotice("点一下棋子，就能标记整块死子");
      else setDead(markGroup(cells, p, dead));
      return;
    }
    if (go) {
      const next = playGo(history, p);
      if (typeof next === "string") setNotice(next);
      else commit(next);
      return;
    }
    if ((jumps ? cells[p] : owner(cells[p])) === turn) {
      setSelected(p === selected ? -1 : p);
      return;
    }
    const next = jumps ? playJump(state, selected, p) : playChess(history, selected, p);
    if (next) commit(next);
    else setNotice(selected < 0 ? "先选一颗自己的棋子" : "试试有圆圈的落点吧");
  }
  // Undo through any computer replies to the most recent human decision.
  const undoIndex = history.reduce(
    (found, s, i) => (i < history.length - 1 && (!humanCount || !bots[s.turn - 1]) ? i : found),
    -1,
  );
  function undo() {
    if (undoIndex < 0) return;
    setHistory(history.slice(0, undoIndex + 1));
    setDead(new Set());
    setSelected(-1);
    setNotice("");
  }
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    const checkDialogs = () => setBlocked(!!document.querySelector("dialog[open]"));
    const observer = new MutationObserver(checkDialogs);
    observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });
    checkDialogs();
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
  }, [modal]);
  useEffect(() => {
    if (!busy || !move) return;
    const count = move.path.length - 1;
    const timer = window.setTimeout(() => setBusy(false), hopMs(count) * count);
    return () => clearTimeout(timer);
  }, [busy, move]);
  useEffect(() => {
    if (!thinking || waiting) return;
    const timer = window.setTimeout(() => {
      if (document.hidden || document.querySelector("dialog[open]")) return;
      const next = go ? goAI(history) : jumps ? jumpAI(history) : chessAI(history);
      if (next) commit(next);
    }, 2000);
    return () => clearTimeout(timer);
  }, [thinking, waiting, history, go, jumps]);

  const fullscreenButton = (
    <button
      disabled={full.switching}
      data-fullscreen-exit={full.focused || undefined}
      onClick={() => void (full.focused ? full.leave() : full.enter())}
    >
      {full.focused ? "退出全屏" : "全屏"}
    </button>
  );
  const help = <button onClick={() => setModal("help")}>玩法</button>;
  const difference = score && score.leader + (review ? "领先" : "约领先") + " " + Math.abs(score.margin) + " 目";
  return (
    <div ref={root} className={"boards" + (full.focused ? " bg-full" : "")} data-skip-startup-greeting>
      {!full.focused && (
        <GameTopBar
          title={titles[game]}
          controls={
            <>
              {help}
              {music && <button onClick={music}>配乐</button>}
              {fullscreenButton}
            </>
          }
          wallets={false}
        />
      )}
      <main className="bg-layout">
        <Board
          key={game + size}
          game={game}
          state={state}
          previous={history.at(-2)}
          selected={selected}
          targets={targets}
          active={active}
          onPoint={act}
          owners={score?.owners}
          dead={dead}
        />
        <section className="bg-panel" aria-label="对局控制">
          {full.focused && (
            <div className="bg-row">
              {help}
              {fullscreenButton}
            </div>
          )}
          {!playing ? (
            <>
              <div className="bg-heading">
                <span className="bg-kicker">{jumps ? "三方对弈" : "同屏对弈"}</span>
                <h2>谁来下棋？</h2>
                <p>{hints[game]}</p>
              </div>
              {go && (
                <div className="bg-row" role="group" aria-label="棋盘大小">
                  {[9, 13, 19].map((n) => (
                    <button
                      key={n}
                      aria-pressed={n === size}
                      onClick={() => {
                        setSize(n);
                        reset(n);
                      }}
                    >
                      {n} 路
                    </button>
                  ))}
                </div>
              )}
              {!jumps && (
                <div className="bg-row">
                  <button aria-pressed={humanCount === 1} onClick={() => setBots([false, true])}>
                    单人对 AI
                  </button>
                  <button aria-pressed={humanCount === 2} onClick={() => setBots([false, false])}>
                    双人对弈
                  </button>
                </div>
              )}
              <div className="bg-seats">
                {seats.map((name, i) => (
                  <div key={name} className="bg-seat" role="group" aria-label={name}>
                    <Badge game={game} seat={i + 1} />
                    <strong>{name}</strong>
                    {[false, true].map((bot) => (
                      <button
                        key={String(bot)}
                        aria-pressed={bots[i] === bot}
                        aria-label={name + (bot ? " AI" : " 真人")}
                        onClick={() => setBots(bots.map((b, j) => (j === i ? bot : !jumps && bot ? false : b)))}
                      >
                        {bot ? "AI" : "真人"}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
              <p className="bg-note">
                {humanCount === 0
                  ? "三位 AI 自动对弈"
                  : humanCount === bots.length
                    ? "同屏轮流走棋"
                    : "简单 AI · 每手思考约 2 秒"}
              </p>
              <button className="bg-primary" onClick={() => setPlaying(true)}>
                {humanCount === 0 ? "开始观战" : "开始对局"}
              </button>
            </>
          ) : (
            <>
              <div className="bg-heading" role="status">
                <span className="bg-kicker">
                  {go ? size + " 路 · " : ""}
                  {`已下 ${history.length - 1} 手`}
                </span>
                <h2 className={result ? "bg-success" : ""}>{status}</h2>
                <p>{turnHint()}</p>
              </div>
              <div className="bg-players">
                {seats.map((name, i) => (
                  <div key={name} className={i + 1 === turn && !review && !result ? "bg-current" : ""}>
                    <Badge game={game} seat={i + 1} />
                    <strong>{name}</strong>
                    <span>
                      {bots[i] ? "AI" : "真人"}
                      {jumps ? " · " + arrived(cells, i + 1) + "/10" : ""}
                    </span>
                  </div>
                ))}
              </div>
              {score && (
                <div className="bg-score" aria-live="polite">
                  <strong>{result ? "终局计分" : review ? "终局复核" : "形势估算"}</strong>
                  <div className="bg-totals">
                    <span>{`黑 ${score.black} 目`}</span>
                    <span>{`白 ${score.white} 目`}</span>
                  </div>
                  <div className="bg-bar">
                    <i style={{ flex: score.black }} />
                    <i style={{ flex: score.neutral * (review || result ? 0 : 1) }} />
                    <i style={{ flex: score.white }} />
                  </div>
                  {!result && <b>{difference}</b>}
                  <p>
                    白方加 {KOMI} 目 · {review || result ? "共有空点平分" : "方块为估计地盘"}
                  </p>
                </div>
              )}
              {review ? (
                <>
                  <button
                    className="bg-primary"
                    onClick={() => {
                      setNotice("");
                      setHistory([
                        ...history.slice(0, -1),
                        {
                          ...state,
                          result: score && `${score.leader}胜 ${Math.abs(score.margin)} 目`,
                          review: false,
                        },
                      ]);
                    }}
                  >
                    确认计分
                  </button>
                  <button
                    onClick={() => {
                      setDead(new Set());
                      setNotice("");
                      setHistory([...history.slice(0, -1), { cells, turn }]);
                    }}
                  >
                    继续下棋
                  </button>
                </>
              ) : result ? (
                <button className="bg-primary" onClick={() => reset()}>
                  再来一局
                </button>
              ) : (
                <>
                  {go && (
                    <div className="bg-row">
                      <button aria-pressed={estimate} onClick={() => setEstimate(!estimate)}>
                        {estimate ? "收起估目" : "查看估目"}
                      </button>
                      <button disabled={!active} onClick={() => commit(pass(state))}>
                        停一手
                      </button>
                    </div>
                  )}
                  <div className="bg-row">
                    <button disabled={busy || undoIndex < 0} onClick={undo}>
                      悔棋
                    </button>
                    <button onClick={() => setPaused(!paused)}>{paused ? "继续" : "暂停"}</button>
                  </div>
                </>
              )}
              {!result && <button onClick={() => setModal("restart")}>重新开局</button>}
            </>
          )}
        </section>
      </main>
      <dialog className="bg-dialog" ref={dialog} aria-labelledby="bg-title" onClose={() => setModal(null)}>
        <h2 id="bg-title">{modal === "help" ? titles[game] + "怎么玩？" : "重新开局？"}</h2>
        {modal === "help" ? (
          <>
            {instructions[game].map((t) => (
              <p key={t}>{t}</p>
            ))}
            <p>方向键移动，空格或回车确认。手柄 A 进入和确认，B 退出操控。</p>
            <button className="bg-primary" onClick={() => dialog.current?.close()}>
              知道了
            </button>
          </>
        ) : (
          <>
            <p>当前棋局会清空，可以重新选择玩家。</p>
            <div className="bg-row">
              <button onClick={() => dialog.current?.close()}>接着下</button>
              <button
                className="bg-primary"
                onClick={() => {
                  reset();
                  dialog.current?.close();
                }}
              >
                确认重开
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
