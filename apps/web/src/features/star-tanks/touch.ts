import { useRef, type PointerEvent } from "react";
import type { Commands } from "./controls";
type Touch = PointerEvent<HTMLCanvasElement>;
type Zone = { seat: number; fire: boolean; x: number; y: number; moved: boolean };
export function useBattleTouch(commands: Commands, players: number, pause: () => void) {
  const zones = useRef(new Map<number, Zone>()),
    last = useRef([-1000, -1000]);
  const id = (e: Touch) => "touch" + e.pointerId;
  function end(e: Touch) {
    const zone = zones.current.get(e.pointerId);
    commands.release(id(e));
    zones.current.delete(e.pointerId);
    if (e.type === "pointerup" && zone && !zone.fire && !zone.moved) pause();
  }
  return {
    onPointerDown(e: Touch) {
      if (e.pointerType === "mouse") {
        pause();
        return;
      }
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      const rect = e.currentTarget.getBoundingClientRect(),
        side = ((e.clientX - rect.left) * players) / rect.width;
      const seat = Math.min(players - 1, Math.floor(side)),
        fire = side - seat >= 0.5;
      zones.current.set(e.pointerId, { seat, fire, x: e.clientX, y: e.clientY, moved: false });
      if (fire) {
        if (e.timeStamp - last.current[seat] < 280) {
          commands.press(id(e), seat, "toggle");
          commands.release(id(e));
          last.current[seat] = -1000;
        } else last.current[seat] = e.timeStamp;
        commands.press(id(e), seat, "fire");
      }
    },
    onPointerMove(e: Touch) {
      const zone = zones.current.get(e.pointerId);
      if (!zone || zone.fire) return;
      const dx = e.clientX - zone.x,
        dy = e.clientY - zone.y;
      commands.release(id(e));
      if (Math.hypot(dx, dy) < 9) return;
      zone.moved = true;
      commands.press(
        id(e),
        zone.seat,
        Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up",
      );
    },
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
  };
}
