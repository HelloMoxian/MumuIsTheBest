import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { holes, ways } from "./jumps";
import { label, owner } from "./xiangqi";
import { names, titles, type Game, type Position } from "./position";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const colors = ["", "var(--cyan-300)", "var(--pink-400)", "var(--warning-300)"];
const star = holes.map((h) => ({ x: 320 + h.x * 40, y: 320 + h.y * 40 }));
const starOutline = range(12)
  .map((i) => {
    const angle = (i * Math.PI) / 6,
      r = i % 2 ? 175 : 302;
    return [320 + Math.sin(angle) * r, 320 - Math.cos(angle) * r].join(",");
  })
  .join(" ");

function Paint() {
  return (
    <defs>
      {[
        ["black", "#79829a", "#242a3b", "#080b17"],
        ["white", "#fff", "#f8faff", "#adb9d3"],
        ["ivory", "#fff9db", "#ffe7ae", "#ce9359"],
        ["1", "#e3ffff", "#51dfff", "#1981c0"],
        ["2", "#ffe7ff", "#ff80ca", "#bb398a"],
        ["3", "#ffffd2", "#ffd256", "#e88329"],
      ].map(([id, light, mid, dark]) => (
        <radialGradient key={id} id={"bg-" + id} cx="34%" cy="23%" r="82%">
          <stop stopColor={light} />
          <stop offset=".5" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
      ))}
      <linearGradient id="bg-sand" x2=".85" y2="1">
        <stop stopColor="#ffe7ac" />
        <stop offset=".55" stopColor="#f7cf87" />
        <stop offset="1" stopColor="#dfae69" />
      </linearGradient>
      <linearGradient id="bg-river">
        <stop stopColor="#d79755" />
        <stop offset=".5" stopColor="#ffe6a7" />
        <stop offset="1" stopColor="#d79755" />
      </linearGradient>
      <radialGradient id="bg-night">
        <stop stopColor="#444888" />
        <stop offset="1" stopColor="#20204e" />
      </radialGradient>
    </defs>
  );
}
function GoGrid({ n }: { n: number }) {
  const end = n * 40,
    low = n === 9 ? 2 : 3;
  const stars = [low, (n - 1) / 2, n - 1 - low];
  return (
    <g className="bg-ink">
      {range(n).map((i) => (
        <g key={i}>
          <path
            d={`M40 ${40 + i * 40}H${end}M${40 + i * 40} 40V${end}`}
            strokeWidth={i === 0 || i === n - 1 ? 2 : 1.2}
          />
          <text x={40 + i * 40} y="16">
            {"ABCDEFGHJKLMNOPQRST"[i]}
          </text>
          <text x="11" y={45 + i * 40}>
            {n - i}
          </text>
        </g>
      ))}
      {stars.flatMap((a) =>
        stars.map((b) =>
          n < 19 && a !== b && (a === stars[1] || b === stars[1]) ? null : (
            <circle key={a * n + b} cx={40 + 40 * a} cy={40 + 40 * b} r="4" />
          ),
        ),
      )}
    </g>
  );
}
function ChessGrid() {
  return (
    <g className="bg-ink">
      <rect x="40" y="200" width="320" height="40" fill="url(#bg-river)" stroke="none" />
      <path
        d="M40 40H360V400H40ZM35 35H365V405H35ZM160 40L240 120M240 40L160 120M160 320L240 400M240 320L160 400"
        fill="none"
      />
      {range(7).map((i) => (
        <path key={i} d={`M${80 + i * 40} 40v160m0 40v160`} />
      ))}
      {range(8).map((i) => (
        <path key={i} d={`M40 ${80 + i * 40}h320`} />
      ))}
      {range(9).map((i) => (
        <g key={i}>
          <text x={40 + i * 40} y="16">
            {i + 1}
          </text>
          <text x={40 + i * 40} y="435">
            {"九八七六五四三二一"[i]}
          </text>
        </g>
      ))}
      {[2, 3, 6, 7].flatMap((row) =>
        (row === 2 || row === 7 ? [1, 7] : [0, 2, 4, 6, 8]).map((col) => (
          <g key={row * 10 + col} transform={`translate(${40 + col * 40} ${40 + row * 40})`} fill="none">
            {col > 0 && <path d="M-9 -3h6v-6M-9 3h6v6" />}
            {col < 8 && <path d="M9 -3h-6v-6M9 3h-6v6" />}
          </g>
        )),
      )}
      <text className="bg-river" x="115" y="228">
        楚 河
      </text>
      <text className="bg-river" x="285" y="228">
        汉 界
      </text>
    </g>
  );
}
function StarGrid() {
  return (
    <>
      <polygon
        points={starOutline}
        fill="url(#bg-night)"
        stroke="var(--violet-400)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {range(6).map((i) => (
        <path
          key={i}
          transform={`rotate(${60 * i} 320 320)`}
          d="M320 21L402 168H238Z"
          fill={colors[[1, 2, 3, 1, 2, 3][i]]}
          opacity=".18"
        />
      ))}
      <path
        d={star
          .flatMap((a, i) => ways[i].map(([j]) => (j > i ? `M${a.x} ${a.y}L${star[j].x} ${star[j].y}` : "")))
          .join("")}
        stroke="var(--ink-secondary)"
        opacity=".4"
      />
      {star.map(({ x, y }, i) => {
        const { home, target } = holes[i];
        return (
          <g key={i}>
            <circle
              cx={x}
              cy={y}
              r="13.5"
              fill="var(--space-950)"
              stroke={colors[target || home] || "var(--ink-secondary)"}
              strokeWidth="1.6"
              opacity={target || home ? 1 : 0.68}
            />
            {target > 0 && (
              <text x={x} y={y + 6} fill={colors[target]} fontWeight="900" textAnchor="middle" fontSize="17">
                {target}
              </text>
            )}
          </g>
        );
      })}
    </>
  );
}
export function Token({ game, piece }: { game: Game; piece: number }) {
  if (game === "xiangqi") {
    const ink = owner(piece) === 1 ? "#b32928" : "#222539";
    return (
      <g className="bg-token">
        <circle r="18.5" fill="url(#bg-ivory)" stroke="#885631" strokeWidth="1" />
        <circle r="15.7" stroke={ink} fill="none" strokeWidth="1.1" />
        <text
          textAnchor="middle"
          y="7.4"
          fontSize="21"
          fontWeight="900"
          fontFamily="Kaiti SC, STKaiti, KaiTi, serif"
          fill={ink}
        >
          {label(piece)}
        </text>
      </g>
    );
  }
  if (game === "go")
    return (
      <circle
        className="bg-token"
        r="18.6"
        fill={piece === 1 ? "url(#bg-black)" : "url(#bg-white)"}
        stroke="var(--space-950)"
        strokeOpacity=".42"
      />
    );
  return (
    <g className="bg-token" fill="var(--space-950)">
      <circle r="17" fill={`url(#bg-${piece})`} stroke={colors[piece]} strokeWidth="1.4" />
      <ellipse cx="-5" cy="-5" rx="1.9" ry="2.6" />
      <ellipse cx="5" cy="-5" rx="1.9" ry="2.6" />
      <path
        d="M-2.5 -3Q0 0 2.5 -3"
        fill="none"
        stroke="currentColor"
        color="var(--space-950)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <text textAnchor="middle" fontWeight="950" y="13" fontSize="14">
        {piece}
      </text>
    </g>
  );
}
type Point = { x: number; y: number };
export const hopMs = (segments: number) => Math.min(340, 1500 / segments);
function Moving({ path, game, piece }: { path: number[]; game: Game; piece: number }) {
  const ref = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    if (
      game !== "chinese-checkers" ||
      !ref.current?.animate ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const end = star[path.at(-1)!];
    const frames: Keyframe[] = [];
    for (let i = 1; i < path.length; i++) {
      const a = star[path[i - 1]],
        b = star[path[i]];
      for (let j = 0; j <= 12; j++) {
        const t = j / 12,
          lift = 4 * t * (1 - t);
        const x = a.x + (b.x - a.x) * t - end.x,
          y = a.y + (b.y - a.y) * t - end.y - 32 * lift;
        const squash = j === 11 ? 0.82 : 1 + 0.1 * lift;
        frames.push({
          transform: `translate(${x}px,${y}px) rotate(${Math.sin(t * Math.PI * 2) * 12}deg) scale(${2 - squash},${squash})`,
        });
      }
    }
    const animation = ref.current.animate(frames, { duration: hopMs(path.length - 1) * (path.length - 1) });
    return () => animation.cancel();
  }, [path, game]);
  return (
    <g ref={ref} className={game === "chinese-checkers" ? "" : "bg-land"}>
      <Token game={game} piece={piece} />
    </g>
  );
}

interface Props {
  game: Game;
  state: Position;
  previous?: Position;
  selected: number;
  targets: number[];
  dead: Set<number>;
  owners?: number[];
  active: boolean;
  onPoint: (p: number) => void;
}
export default function Board({
  game,
  state,
  previous,
  selected,
  targets,
  dead,
  owners,
  active,
  onPoint,
}: Props) {
  const go = game === "go",
    jumps = game === "chinese-checkers";
  const n = go ? Math.sqrt(state.cells.length) : 9;
  const w = jumps ? 640 : 40 * (n + 1),
    h = game === "xiangqi" ? 440 : w;
  const points: Point[] = jumps
    ? star
    : state.cells.map((_, i) => ({ x: 40 + (i % n) * 40, y: 40 + Math.floor(i / n) * 40 }));
  const [cursor, setCursor] = useState(Math.floor(points.length / 2));
  const [show, setShow] = useState(false);
  const at = points[cursor];
  const path = state.move?.path ?? [],
    last = path.at(-1);
  const name = (p: number) => {
    const c = state.cells[p];
    return !c
      ? "空位"
      : game === "xiangqi"
        ? names.xiangqi[owner(c) - 1] + label(c)
        : names[game][c - 1] + "棋子";
  };
  function shift(dx: number, dy: number) {
    let score = Infinity,
      pick = cursor;
    points.forEach((p, i) => {
      const x = p.x - at.x,
        y = p.y - at.y;
      const forward = dx * x + dy * y;
      if (forward < 1) return;
      const cost = forward + Math.abs(dy * x - dx * y) * 1.3;
      if (cost < score) {
        score = cost;
        pick = i;
      }
    });
    setCursor(pick);
    setShow(true);
  }
  function locate(e: MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * w) / rect.width,
      y = ((e.clientY - rect.top) * h) / rect.height;
    let distance = 29,
      index = -1;
    points.forEach((p, i) => {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < distance) {
        index = i;
        distance = d;
      }
    });
    if (index >= 0) setCursor(index);
    setShow(index >= 0);
    return index;
  }
  const position = jumps
    ? `第 ${holes[cursor].cube[0] + 9} 行，第 ${1 + holes.slice(0, cursor).filter((h) => h.y === at.y).length} 个`
    : `第 ${Math.floor(cursor / n) + 1} 行，第 ${(cursor % n) + 1} 列`;
  const directions: [string, string, number, number][] = [
    ["左", "←", -1, 0],
    ["上", "↑", 0, -1],
    ["下", "↓", 0, 1],
    ["右", "→", 1, 0],
  ];
  return (
    <div className="bg-stage">
      <div className="bg-space">
        <div
          className="bg-board"
          style={{ aspectRatio: w / h, width: `min(100cqw, ${(100 * w) / h}cqh)` }}
          tabIndex={0}
          role="application"
          data-gamepad-surface
          aria-label={titles[game] + "棋盘，方向键移动，空格确认"}
          aria-describedby="bg-point"
          onFocus={() => setShow(true)}
          onBlur={() => setShow(false)}
          onKeyDown={(e) => {
            const dir = directions.find(
              (_, i) => ["ArrowLeft", "ArrowUp", "ArrowDown", "ArrowRight"][i] === e.key,
            );
            if (dir) {
              e.preventDefault();
              shift(dir[2], dir[3]);
            }
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              if (!e.repeat && active) onPoint(cursor);
            }
          }}
        >
          <svg
            viewBox={`0 0 ${w} ${h}`}
            data-no-ui-translation
            onMouseMove={(e) => {
              if (active) locate(e);
            }}
            onMouseLeave={() => setShow(false)}
            onClick={(e) => {
              if (active) {
                const i = locate(e);
                if (i >= 0) {
                  e.currentTarget.parentElement?.focus({ preventScroll: true });
                  onPoint(i);
                  setShow(false);
                }
              }
            }}
          >
            <Paint />
            {!jumps && <rect width={w} height={h} rx={w * 0.035} fill="url(#bg-sand)" />}
            {go ? <GoGrid n={n} /> : jumps ? <StarGrid /> : <ChessGrid />}
            {path.length > 1 && (
              <polyline
                points={path.map((i) => points[i].x + "," + points[i].y).join(" ")}
                fill="none"
                stroke={jumps ? colors[state.cells[last!]] : "var(--space-850)"}
                strokeWidth="3"
                strokeDasharray="5 5"
              />
            )}
            {points.map(({ x, y }, i) => {
              const c = state.cells[i];
              const target = targets.includes(i),
                marked = selected === i;
              return (
                <g key={i} transform={`translate(${x} ${y})`}>
                  {!!owners?.[i] && (!c || dead.has(i)) && (
                    <rect
                      x="-8"
                      y="-8"
                      width="16"
                      height="16"
                      rx="2"
                      fill={owners[i] === 1 ? "var(--space-950)" : "white"}
                      stroke="var(--space-950)"
                    />
                  )}
                  {!!c && i !== last && (
                    <g opacity={dead.has(i) ? 0.28 : 1}>
                      <Token game={game} piece={c} />
                    </g>
                  )}
                  {previous && state.move?.taken.includes(i) && (
                    <g className="bg-taken" key={"take-" + i}>
                      <Token game={game} piece={previous.cells[i]} />
                    </g>
                  )}
                  {i === path[0] && path.length > 1 && (
                    <circle
                      r="10"
                      stroke={jumps ? "white" : "var(--space-850)"}
                      fill="none"
                      strokeDasharray="4 3"
                      strokeWidth="2"
                    />
                  )}
                  {(target || marked) && (
                    <circle
                      r={c ? 20 : 9}
                      stroke={c ? "var(--violet-600)" : jumps ? "white" : "var(--space-950)"}
                      strokeWidth={c ? 3.5 : 2.2}
                      fill={c ? "none" : "var(--cyan-300)"}
                    />
                  )}
                  {marked && <circle r="22" stroke="var(--cyan-300)" strokeWidth="3" fill="none" />}
                  {dead.has(i) && <path d="M-12 -12L12 12M12 -12L-12 12" stroke="#a42221" strokeWidth="4" />}
                </g>
              );
            })}
            {last !== undefined && (
              <g key={"last-" + last} transform={`translate(${points[last].x} ${points[last].y})`}>
                <g opacity={dead.has(last) ? 0.22 : 1}>
                  <Moving path={path} game={game} piece={state.cells[last]} />
                </g>
                {dead.has(last) || selected === last || targets.includes(last) ? null : go ? (
                  <circle r="4.6" fill="var(--cyan-300)" stroke="var(--space-950)" />
                ) : (
                  <circle
                    r="20"
                    fill="none"
                    stroke={jumps ? "white" : "var(--violet-600)"}
                    strokeWidth="2.2"
                    strokeDasharray="6 4"
                  />
                )}
              </g>
            )}
            {active && show && (
              <g transform={`translate(${at.x} ${at.y})`}>
                {go && !state.review && !state.cells[cursor] && (
                  <g opacity=".5">
                    <Token game={game} piece={state.turn} />
                  </g>
                )}
                <circle
                  r="21"
                  fill="none"
                  stroke={jumps ? "white" : "var(--space-950)"}
                  strokeWidth="2.5"
                  strokeDasharray="6 3"
                />
              </g>
            )}
          </svg>
          <span className="bg-reader" id="bg-point" aria-live="polite">
            {position}，{name(cursor)}
            {targets.includes(cursor) ? "，可走" : ""}
          </span>
        </div>
      </div>
      <div className="bg-touch">
        {directions.map(([name, icon, x, y]) => (
          <button key={icon} aria-label={"向" + name} disabled={!active} onClick={() => shift(x, y)}>
            {icon}
          </button>
        ))}
        <button disabled={!active} onClick={() => onPoint(cursor)}>
          {go && !state.review ? "落子" : "确认"}
        </button>
      </div>
    </div>
  );
}
