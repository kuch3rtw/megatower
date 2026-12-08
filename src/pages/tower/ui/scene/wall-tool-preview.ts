import Phaser from 'phaser';
import { floorCells, roomEdges, type Game, type RoomEdge, type WallTool } from '../../../../entities/tower';
import { assessWallEdit } from '../../model/layout-edits';
import type { GameStore } from '../../model/types';
import { wallPoint } from './room-projection';
import { line, type Point } from './scene-art';

type WallSession = Pick<GameStore, 'game' | 'floor' | 'resetting' | 'running'>;

export function edgePoint(edge: RoomEdge, along: number, height = 0) {
  return wallPoint(edge.anchor, edge.axis, along, height);
}

export class WallToolPreview {
  private tool: WallTool | null = null;
  private selection?: string;
  private guides?: { game: Game; tool: WallTool | null; selection?: string; disabled: boolean };

  constructor(
    private readonly graphics: Phaser.GameObjects.Graphics,
    private readonly onSelection: (valid: boolean, selected: boolean) => void
  ) {}

  get active() {
    return this.tool;
  }

  get selected() {
    return this.tool && this.selection ? { tool: this.tool, key: this.selection } : null;
  }

  activate(tool: WallTool | null) {
    this.tool = tool;
    this.selection = undefined;
    this.onSelection(false, false);
  }

  pick(viewed: Game, point: Point, distance: number) {
    let selected: string | undefined;
    for (const [key, edge] of roomEdges(viewed)) {
      if (edge.exterior) continue;
      const a = edgePoint(edge, 0);
      const b = edgePoint(edge, floorCells);
      const x = b.x - a.x, y = b.y - a.y;
      const amount = Phaser.Math.Clamp(((point.x - a.x) * x + (point.y - a.y) * y) / (x * x + y * y), 0, 1);
      const error = Math.hypot(point.x - a.x - amount * x, point.y - a.y - amount * y);
      if (error < distance) {
        selected = key;
        distance = error;
      }
    }
    this.selection = selected;
  }

  draw(game: Game, session: WallSession) {
    const tool = this.active;
    const selection = this.selection;
    const disabled = session.resetting || (session.running && session.floor === 0);
    const previous = this.guides;
    if (previous?.tool === tool && (!tool || (previous.game === game && previous.selection === selection && previous.disabled === disabled))) {
      return;
    }
    const valid = Boolean(tool && selection && assessWallEdit(session, selection, tool));
    this.guides = { game, tool, selection, disabled };
    this.onSelection(valid, Boolean(selection));
    this.graphics.clear();
    if (!tool) return;
    for (const [key, edge] of roomEdges(game)) {
      if (edge.exterior) continue;
      const selected = selection === key;
      const solid = tool === 'wall';
      const door = tool === 'door';
      const a = edgePoint(edge, 0, selected && solid ? 0.1 : 0);
      const b = edgePoint(edge, floorCells, selected && solid ? 0.1 : 0);
      const color = selected ? (valid ? 0x91fbed : 0xff8292) : 0x749aa4;
      if (selected && door) {
        line(this.graphics, a, edgePoint(edge, 1), color, 1, 3);
        line(this.graphics, edgePoint(edge, floorCells - 1), b, color, 1, 3);
        line(this.graphics, edgePoint(edge, 1), edgePoint(edge, floorCells - 1), color, 0.45, 1);
      } else {
        line(this.graphics, a, b, color, selected ? 1 : 0.58, selected ? 3 : 1);
      }
    }
  }
}
