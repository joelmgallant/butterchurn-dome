export const FAKE_ROOM_VIEWS: string[];
/** The pixels lit in the pillar's part of the picture on one page, with the room showing and with it not. */
export interface LitCounts {
  roomShowing: number;
  roomHidden: number;
}
export function hidingProblems(hiding: LitCounts, plain: LitCounts): string[];
