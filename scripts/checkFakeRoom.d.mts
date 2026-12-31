export const FAKE_ROOM_VIEWS: string[];
/** The pixels lit in a part of the picture on one page, with the room showing and with it not. */
export interface LitCounts {
  roomShowing: number;
  roomHidden: number;
}
/** What is being measured: the effect's name, where it takes points away, and the option that switches it off. */
export interface MeasuredEffect {
  effect: string;
  where: string;
  off: string;
}
export function roomEffectProblems(measured: MeasuredEffect, withEffect: LitCounts, without: LitCounts): string[];
