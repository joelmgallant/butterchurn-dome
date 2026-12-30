export interface DebugTab {
  type: string;
  url: string;
  webSocketDebuggerUrl?: string;
}

export interface StatusSample {
  text: string;
  fps: number;
  presenting: boolean;
  scene: string;
  room: string;
  streaks: string;
}

export interface LogRow {
  scene: string;
  formation: string;
  streaks: string;
  room: string;
  preset: string;
  seconds: number;
  min: number;
  avg: number;
  max: number;
}

export function domeTabs<Tab extends Partial<DebugTab>>(tabs: Tab[], fragment: string): Tab[];
export function watchedIndex(statuses: (Pick<StatusSample, "presenting"> | undefined)[]): number;
export function formationOf(scene: string): string;
export function sampleKey(sample: StatusSample): string;
export function rowFor(key: string, samples: number[]): LogRow;
