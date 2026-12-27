import { useCallback, useEffect, useRef, useState } from "react";
import { GameTopBar } from "../../shared/GameTopBar";
import { useGameControllers } from "../../shared/controllers/useGameControllers";
import { ControllerSetup } from "../../shared/controllers/ControllerSetup";
import { SiteFullscreenButton } from "../../shared/SiteFullscreen";
import { useAudioPreferences } from "../../shared/audio/audio-store";
import { useGlobalMusicPanel } from "../../shared/audio/music-panel";
import { Commands, controls, keys, keySeat } from "./controls";
import { Effects } from "./audio";
import { STEP, changeLevel, difficulty, gifts, newBattle, step } from "./engine";
import { ArenaArt, artPath, pixels } from "./renderer";
import { useBattleTouch } from "./touch";
import { Status, Team } from "./Hud";
import "./star-tanks.css";

type Screen = "start" | "active" | "paused" | "over";
type Panel = "操作" | "重新开始" | "难度";
export default function StarTanks() {
  const canvas = useRef<HTMLCanvasElement>(null);

  const [g, setGame] = useState(() => newBattle(1)),
    [commands] = useState(() => new Commands());
  const [audio] = useState(() => new Effects()),
    [art] = useState(() => new ArenaArt());
  const [ready, setReady] = useState(false),
    [screen, setScreen] = useState<Screen>("start");
  const [panel, setPanel] = useState<Panel | null>(null),
    [message, notify] = useState("");
  const [sound, setSound] = useState(false),
    settings = useAudioPreferences(),
    music = useGlobalMusicPanel();
  const playing = useRef(false);
  const [, refresh] = useState(0);

  const show = useCallback(
    (value: Screen) => {
      commands.reset();
      playing.current = value === "active";
      setScreen(value);
      if (playing.current) {
        notify("");
        canvas.current?.focus({ preventScroll: true });
      }
    },
    [commands],
  );
  const pause = useCallback(() => {
    if (playing.current) show("paused");
  }, [show]);
  function open(next: Panel) {
    pause();
    setPanel(next);
  }
  function start(n: 1 | 2) {
    setGame(newBattle(n, g.difficulty));
    setPanel(null);
    notify("");
    show("active");
  }
  const touch = useBattleTouch(commands, g.players.length, pause);
  // Also pause on controllers which disappear without a disconnect event.
  const lastPads = useRef<number[]>([]);
  const controllers = useGameControllers(controls, {
    playerCount: g.players.length,
    enabled: screen === "active",
    editing: panel === "操作",
    onDisconnect: () => {
      if (playing.current) {
        pause();
        notify("手柄已断开。连接后继续，也可以用键盘。");
      }
    },
    onActions: (events) => {
      for (const e of events) {
        const id = "pad" + e.player + e.action;
        if (e.type === "release") commands.release(id);
        else if (e.type === "press" && playing.current) {
          if (e.action === "pause") pause();
          else commands.press(id, e.player, e.action);
        }
      }
    },
  });
  useEffect(() => {
    const ids = controllers.devices.map((d) => d.index);
    if (playing.current && lastPads.current.some((id) => !ids.includes(id))) {
      pause();
      notify("手柄已断开。连接后继续，也可以用键盘。");
    }
    lastPads.current = ids;
  }, [controllers.devices, pause]);
  function closePanel() {
    controllers.cancelCapture();
    setPanel(null);
  }
  useEffect(() => {
    let cancelled = false;
    void art.load().then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
      audio.close();
    };
  }, [art, audio]);
  useEffect(() => {
    if (!ready) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let previous = performance.now(),
      frame = 0,
      acc = 0;
    const render = (now: number) => {
      const current = g;
      if (playing.current) {
        acc += Math.min(0.1, (now - previous) / 1000);
        const before = Math.ceil(current.clearTicks * STEP);
        while (acc >= STEP) {
          step(current, commands.read());
          acc -= STEP;
        }
        if (current.phase === "lost") show("over");
        if (Math.ceil(current.clearTicks * STEP) !== before) refresh((v) => v + 1);
        if (current.sounds.size || sound) {
          try {
            audio.play(current.sounds, current.plane?.x);
          } catch {
            audio.close();
            setSound(false);
            notify("音效暂时不可用");
          }
          current.sounds.clear();
        }
      }
      previous = now;
      if (canvas.current) art.draw(canvas.current, current, motion.matches);
      if (playing.current) frame = requestAnimationFrame(render);
    };
    render(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [ready, screen, art, audio, g, commands, show, sound]);
  useEffect(() => {
    if (screen === "paused" || screen === "start") audio.quiet();
  }, [screen, audio]);
  useEffect(() => {
    function down(e: KeyboardEvent) {
      if (e.metaKey || e.altKey || e.ctrlKey || e.defaultPrevented || document.querySelector("dialog[open]"))
        return;
      if (panel) {
        if (e.code === "Escape" && !controllers.capture) setPanel(null);
        return;
      }
      if (e.code === "KeyP" || e.code === "Escape") {
        if (!e.repeat && screen === "paused" && e.code === "KeyP") show("active");
        else if (!e.repeat) pause();
        return;
      }
      if (!playing.current || !keys[e.code]) return;
      if (e.target instanceof HTMLButtonElement && e.code === "Space") return;
      e.preventDefault();
      if (!e.repeat) commands.press(e.code, keySeat(e.code, g.players.length), keys[e.code]);
    }
    const up = (e: KeyboardEvent) => commands.release(e.code);
    const hide = () => {
      if (document.hidden) pause();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", pause);
    window.addEventListener("pagehide", pause);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", pause);
      window.removeEventListener("pagehide", pause);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [panel, commands, show, pause, g, screen, controllers.capture]);
  const rate = difficulty(g.difficulty);
  const active = screen === "active";
  const muted = !settings.preferences.effectsEnabled || !settings.preferences.effectsVolume;
  function flipAudio() {
    if (sound) {
      audio.close();
      setSound(false);
      return;
    }
    if (muted) {
      pause();
      music?.();
      return;
    }
    void audio
      .enable()
      .then(() => setSound(true))
      .catch(() => {
        audio.close();
        notify("请点击音效开关重试");
      });
  }
  const title =
    screen === "over"
      ? g.health
        ? "车队休整一下"
        : "星堡需要修复"
      : screen === "paused"
        ? "休息一下"
        : "守护星堡";
  return (
    <div
      className={"st-game st-" + (active ? "playing" : screen)}
      data-gamepad-native={active ? "playing" : undefined}
      data-skip-startup-greeting
    >
      <div className="st-body" inert={!!panel}>
        {(!ready || message || art.missing) && (
          <div className="st-notice" role="status">
            {!ready ? "正在准备坦克…" : message || "部分图像暂时不可用，已用图形代替"}
          </div>
        )}
        <main className="st-main">
          {!active && screen !== "start" && <Status game={g} />}
          <div className="st-arena">
            <canvas
              ref={canvas}
              width={pixels}
              height={(pixels * 9) / 16}
              {...(active ? touch : {})}
              role="img"
              aria-labelledby="st-title"
              tabIndex={-1}
            />
            <span hidden id="st-title">
              星堡坦克战场，移动坦克，保护下方基地
            </span>
            {active && g.phase === "clear" && (
              <div className="st-clear" role="status">
                第 {g.stage} 关完成 <b>{Math.ceil(g.clearTicks * STEP)}</b>
              </div>
            )}
            {!active && (
              <div className="st-cover">
                <div className="st-menu">
                  <h2 role="status">{title}</h2>
                  {screen === "start" && <p>击败彩环坦克，拾取星星升级</p>}
                  {screen === "over" && (
                    <p>
                      第 {g.stage} 关 · 得分 {g.score}
                    </p>
                  )}
                  {screen === "paused" ? (
                    <button
                      className="st-primary"
                      onClick={() => {
                        notify("");
                        show("active");
                      }}
                    >
                      继续游戏
                    </button>
                  ) : (
                    <div className="st-choices">
                      <button disabled={!ready} className="st-primary" onClick={() => start(1)}>
                        单人出发
                      </button>
                      <button disabled={!ready} onClick={() => start(2)}>
                        双人同玩
                      </button>
                    </div>
                  )}
                  <p>按住 A 或空格开炮 · B 或 P 暂停</p>
                  {screen === "start" && <p>触屏左侧滑动，右侧开炮</p>}
                </div>
              </div>
            )}
          </div>
          {!active && screen !== "start" && <Team game={g} />}
        </main>
        <GameTopBar
          title="星堡坦克"
          wallets={false}
          controls={
            <>
              <button onClick={() => open("难度")}>难度 {g.difficulty}</button>
              {active && (
                <button data-gamepad-pause onClick={pause}>
                  暂停
                </button>
              )}
              {screen === "paused" && <button onClick={() => open("重新开始")}>重新开始</button>}
              <button onClick={() => open("操作")}>操作</button>
              <button onClick={() => music?.()}>音乐</button>
              <button aria-pressed={sound && !muted} onClick={flipAudio}>
                {sound && !muted ? "音效开" : "音效关"}
              </button>
              <SiteFullscreenButton />
            </>
          }
        />
      </div>
      {panel && (
        <div className="st-layer">
          <div className="st-panel" role="dialog" aria-modal="true" aria-label={panel}>
            <header>
              <h2>{panel}</h2>
              <button autoFocus onClick={closePanel}>
                {panel === "重新开始" ? "取消" : "返回"}
              </button>
            </header>
            {panel === "重新开始" ? (
              <>
                <p>放下当前进度，从第一关重新出发？</p>
                <div className="st-choices">
                  <button onClick={() => start(1)}>单人重新开始</button>
                  <button onClick={() => start(2)}>双人重新开始</button>
                </div>
              </>
            ) : panel === "难度" ? (
              <>
                <div className="st-levels">
                  {Array.from({ length: 10 }, (_, i) => (
                    <button
                      key={i}
                      aria-pressed={g.difficulty === i + 1}
                      onClick={() => {
                        changeLevel(g, i + 1);
                        refresh((v) => v + 1);
                      }}
                    >
                      {g.difficulty === i + 1 ? "✓ " : ""}
                      {i + 1}
                    </button>
                  ))}
                </div>
                <p>
                  每辆敌车平均每秒尝试开炮 {Number(rate.rate.toFixed(1))} 次，弹速是我方普通弹的{" "}
                  {rate.ratio * 100}%。
                </p>
                <p>开火时间随机，每辆敌车最多同时有两颗子弹。</p>
                <button className="st-primary" onClick={closePanel}>
                  确定
                </button>
              </>
            ) : (
              <>
                <p>手柄用十字键或左摇杆移动，按住 A / RT 开炮，X 切换弹道，B 或菜单键暂停，按下左摇杆全屏。</p>
                <p>1P 的光晕是淡黄色，2P 是淡橙色。敌车从一到十点生命，按下面的颜色排列。</p>
                <div className="st-lineup">
                  {Array.from({ length: 10 }, (_, i) => (
                    <span key={i}>
                      <img src={artPath("enemy-" + (i + 1))} alt="" />
                      {i + 1}
                    </span>
                  ))}
                </div>
                <p>
                  触摸左半边滑动，右半边按住开炮，双击右边换弹道。轻点左边或鼠标点击战场暂停。双人时各用自己半边的左右区域。
                </p>
                <p>
                  双人键盘　1P 用 WASD、J 开炮、K 换弹道。2P 用方向键、空格开炮、/ 换弹道。单人两套都可用。P
                  暂停或继续。
                </p>
                <p>
                  第一关有 31 辆敌车，每过一关多 1 辆。第一关同屏 4 辆，之后每关多 1 辆，最多 20
                  辆，其中挖掘机最多 2
                  辆。全队共享十辆车，中弹减一点生命、降一档火力。基地从银白变成金红时要尽快维修，己方炮弹不会伤到基地。
                </p>
                <p>
                  吃星星升级！二、三档点按一发，按住逐颗连发，最多同时在场 2、3
                  颗。四档双发能拆加固墙。五档起每档多一发，六档能破钢墙和切换散射，八档能清树。散射时点按打一发，按住逐发射击，远处最多左右偏两格。特殊弹药每次持续
                  30 秒。
                </p>
                <p>
                  黄色挖掘机平时慢慢开，每损失 5 点生命就会飞快转移。它能穿砖，遇阻停下抛砖，第 5
                  次停下时爆炸。普通砖一发打破，有金属条的砖要用四档以上火力逐层拆掉。
                </p>
                <p>
                  加速器每次提速 5%，最高加
                  200%。中弹时速度也降一级。拾取炸弹呼叫飞机，清除普通敌车。每次空袭扣除挖掘机最大生命的
                  30%，至少留 1 点。
                </p>
                <div className="st-guide">
                  {Object.entries(gifts).map(([id, name]) => (
                    <span key={id}>
                      <img src={artPath(id)} alt="" />
                      {name}
                    </span>
                  ))}
                </div>
                <ControllerSetup definition={controls} session={controllers} lockPlayerCount />
                <button onClick={closePanel}>返回游戏</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
