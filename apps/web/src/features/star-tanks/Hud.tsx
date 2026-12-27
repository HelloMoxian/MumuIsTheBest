import { AMMO, count, sequentialFire, remaining, type Battle, type Pilot } from "./engine";
import { artPath } from "./renderer";
export function Status({ game: g }: { game: Battle }) {
  return (
    <aside className="st-status">
      <section className="st-sector">
        <div>
          <strong>第 {g.stage} 关</strong>
          <span>{g.name}</span>
        </div>
      </section>
      <section className="st-stats">
        <div>
          <img src={artPath("home")} alt="" />
          <span>基地</span>
          <b>{g.health}</b>
        </div>
        <progress aria-label="基地生命" max={1000} value={g.health} />
        <div>
          <img src={artPath("enemy-1")} alt="" />
          <span>剩余敌军</span>
          <b>{remaining(g)}</b>
        </div>
        <div>
          <img src={artPath("hero-1")} alt="" />
          <span>备用坦克</span>
          <b>{g.stock}</b>
        </div>
        <div>
          <img src={artPath("star")} alt="" />
          <span>得分</span>
          <b>{g.score}</b>
        </div>
      </section>
    </aside>
  );
}
function Player({ p }: { p: Pilot }) {
  return (
    <section className={"st-pilot st-p" + p.seat}>
      <div className="st-model">
        <img src={artPath("hero-" + p.tier)} alt="" />
        <div>
          <strong>{p.seat + 1}P</strong>
          <span>火力 {p.tier} 档</span>
        </div>
      </div>
      <div className="st-health">
        <span>生命</span>
        <b>{p.hp} / 20</b>
      </div>
      <progress aria-label={p.seat + 1 + "号玩家生命"} max={20} value={p.hp} />
      {p.hp > 0 ? (
        <>
          <div className="st-rounds">
            <span>
              {sequentialFire(p.tier)
                ? `连发 · 最多 ${count(p.tier)} 发`
                : p.tier >= 6 && p.scatter
                  ? `散射 · 最多 ${count(p.tier)} 发`
                  : `${count(p.tier)} 发 · 直射`}
            </span>
            <div>
              {Array.from({ length: count(p.tier) }, (_, i) => (
                <i key={i} />
              ))}
            </div>
          </div>
          <div>速度 +{p.speedLevel * 5}%</div>
          <div className="st-power">
            {p.ammo ? (
              <>
                <img src={artPath(p.ammo)} alt="" />
                {AMMO[p.ammo]} <b>{Math.ceil(p.time)} 秒</b>
              </>
            ) : p.notice > 0 ? (
              p.note
            ) : p.shield > 0 ? (
              "护盾 " + Math.ceil(p.shield) + " 秒"
            ) : p.boat ? (
              "可渡河"
            ) : (
              "普通弹"
            )}
          </div>
        </>
      ) : (
        <span>{p.respawn ? "换车中…" : "已退场"}</span>
      )}
    </section>
  );
}
export function Team({ game }: { game: Battle }) {
  return (
    <aside className="st-team">
      {game.players.map((p) => (
        <Player p={p} key={p.seat} />
      ))}
    </aside>
  );
}
