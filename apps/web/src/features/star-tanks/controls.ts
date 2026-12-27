import { registerGameControls } from "../../shared/controllers/registry";
import { directions, type Input, type Direction } from "./engine";

const names = { up: "向上", down: "向下", left: "向左", right: "向右" };
export const controls = registerGameControls({
  id: "star-tanks",
  label: "星堡坦克",
  maxPlayers: 2,
  actions: [
    ...(Object.keys(names) as Direction[]).map((direction) => ({
      id: direction,
      direction,
      label: names[direction],
      description: "按住移动，松开保持朝向",
      defaults: [],
    })),
    {
      id: "fire",
      label: "开炮",
      description: "按住连续开炮",
      defaults: [
        { kind: "button", index: 0 },
        { kind: "button", index: 7 },
      ],
    },
    {
      id: "toggle",
      label: "切换弹道",
      description: "六档起切换散射和直射",
      defaults: [{ kind: "button", index: 2 }],
    },
    { id: "pause", label: "暂停", description: "休息一下", defaults: [{ kind: "button", index: 9 }] },
  ],
});
type Action = Direction | "fire" | "toggle";
export const keys: Record<string, Action> = {
  KeyW: "up",
  KeyS: "down",
  KeyA: "left",
  KeyD: "right",
  KeyJ: "fire",
  KeyK: "toggle",
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  Space: "fire",
  Slash: "toggle",
};
export function keySeat(code: string, players: number) {
  return players === 2 && !code.startsWith("Key") ? 1 : 0;
}
export class Commands {
  private held = new Map<string, { seat: number; action: string }>();
  private taps = new Set<number>();
  private toggles = new Set<number>();
  press(id: string, seat: number, action: string) {
    if (this.held.has(id)) return;
    this.held.set(id, { seat, action });
    if (action === "fire") this.taps.add(seat);
    if (action === "toggle") this.toggles.add(seat);
  }
  release(id: string) {
    this.held.delete(id);
  }
  reset() {
    this.held.clear();
    this.taps.clear();
    this.toggles.clear();
  }
  read() {
    const inputs: Input[] = [{ toggle: this.toggles.has(0) }, { toggle: this.toggles.has(1) }];
    this.toggles.clear();
    for (const seat of this.taps) inputs[seat].fire = true;
    this.taps.clear();
    for (const { seat, action } of this.held.values()) {
      if (action === "fire") inputs[seat].fire = true;
      if (Object.hasOwn(directions, action)) inputs[seat].dir = action as Direction;
    }
    return inputs;
  }
}
