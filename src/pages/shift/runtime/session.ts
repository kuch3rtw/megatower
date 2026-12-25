import type { GuardId, GuardPlan } from './guard';
import { Game, Guide, type InteractionId, type RelayAction, type Hint, type HintMode, type Point } from '../../../entities/shift';
import type { Aim } from '../../../features/shift-controls';
import type { Practice } from '../ui/Dialogs';
import type { Run } from '../api/history';
import type { createView } from '../view';

export type View = ReturnType<typeof createView>;
export type Sync = (hint?: Hint, rendering?: boolean) => void;
export type Reset = (start: boolean, room?: Practice) => void;
export type Zoom = (z: number, from?: Point, to?: Point) => void;

export type ActionChoice = (
  | { room: 'hall' | 'bay'; id: InteractionId | '10' }
  | { room: 'vent'; id: RelayAction }
  | { room: 'guard'; id: GuardId; inside: boolean; plan?: GuardPlan }
) & {
  cell: Point;
  position: Point;
  offset: Point;
  effect?: import('./consequence').Consequence;
  preview?: 'walk' | 'use' | 'hide';
};

export class ShiftSession {
  lesson: Guide;
  practice?: Practice;
  previous?: Point[];
  choice?: ActionChoice;
  inspection?: { title: string; detail: string; cell: Point; offset: Point; guard?: GuardId; hero: boolean };
  inspectPass?: '09' | '10';
  goal?: 'case' | 'lift';
  access?: '09' | '10';
  hintMode: HintMode = 'full';
  aim: Aim = '';
  paused = false;
  ready = false;
  constructor(readonly history: { runs: Run[]; guide: boolean }, public game: Game) {
    this.lesson = this.createLesson();
  }

  private createLesson() {
    return new Guide(new Set(this.history.runs.flatMap(r => r.used)));
  }

  begin(game: Game, start: boolean, practice?: Practice) {
    this.choice = undefined;
    this.inspection = undefined;
    this.inspectPass = undefined;
    this.goal = undefined;
    this.access = undefined;
    this.game = game;
    this.practice = practice;
    this.paused = false;
    this.aim = '';
    if (practice === 'descent') game.startDescentPractice();
    else if (practice === 'bay') game.startBayPractice();
    else if (practice === 'vent') game.startVentPractice();
    else if (start) game.lift.board();
    this.lesson = this.createLesson();
  }
}
