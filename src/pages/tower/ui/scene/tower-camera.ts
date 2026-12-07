import Phaser from 'phaser';
import type { Cell } from '../../../../entities/tower';
import { floorViewBounds, iso, tileHeight, tileWidth } from './scene-art';
import { plazaView } from './scene-config';

export class TowerCamera {
  private targetZoom = plazaView.zoom;
  private focusX = plazaView.x;
  private focusY = plazaView.y;
  focusedRoom?: Cell;

  constructor(
    private readonly camera: Phaser.Cameras.Scene2D.Camera,
    private readonly gameSize: Phaser.Structs.Size,
    private readonly viewBounds: (focusOnRooms?: boolean) => ReturnType<typeof floorViewBounds>
  ) {}

  snapToTarget() {
    this.camera.setZoom(this.targetZoom).centerOn(this.focusX, this.focusY);
  }

  update(delta: number) {
    const camera = this.camera;
    const ease = 1 - Math.exp(-delta / 85);
    camera.setZoom(Phaser.Math.Linear(camera.zoom, this.targetZoom, ease));
    camera.centerOn(
      Phaser.Math.Linear(camera.scrollX + camera.width / 2, this.focusX, ease),
      Phaser.Math.Linear(camera.scrollY + camera.height / 2, this.focusY, ease)
    );
  }

  panBy(dx: number, dy: number) {
    this.moveFocus(this.focusX - dx / this.camera.zoom, this.focusY - dy / this.camera.zoom);
  }

  pinchBy(ratio: number, x: number, y: number) {
    this.zoomBy(this.targetZoom * (ratio - 1), x, y);
  }

  zoomBy(amount: number, x = this.camera.width / 2, y = this.camera.height / 2) {
    const { width, height } = this.camera;
    const zoom = Phaser.Math.Clamp(this.targetZoom + amount, this.overviewZoom() * 0.50, 3.25);
    const shift = 1 / this.targetZoom - 1 / zoom;
    this.moveFocus(this.focusX + (x - width / 2) * shift, this.focusY + (y - height / 2) * shift);
    this.targetZoom = zoom;
  }

  focusRoom(cell: Cell) {
    this.focusedRoom = cell;
    const previous = { zoom: this.targetZoom, x: this.focusX, y: this.focusY };
    const { width, height } = this.gameSize;
    this.targetZoom = Math.min(3.25, width / (tileWidth * 1.3), height * 0.38 / tileHeight);
    const point = iso(cell.x, cell.y, 14);
    this.moveFocus(point.x, point.y + height * 0.18 / this.targetZoom);
    return () => {
      this.focusedRoom = undefined;
      this.targetZoom = previous.zoom;
      this.moveFocus(previous.x, previous.y);
    };
  }

  reset(roomView: boolean) {
    const bounds = this.viewBounds(roomView);
    this.targetZoom = this.overviewZoom(bounds, roomView);
    this.moveFocus((bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2);
  }

  private moveFocus(x: number, y: number) {
    const bounds = this.viewBounds();
    this.focusX = Phaser.Math.Clamp(x, bounds.minX - 240, bounds.maxX + 240);
    this.focusY = Phaser.Math.Clamp(y, bounds.minY - 150, bounds.maxY + 150);
  }

  private overviewZoom(bounds = this.viewBounds(), roomView = false) {
    const { width, height } = this.gameSize;
    return Math.min(width / ((roomView ? 114 : 132) + bounds.maxX - bounds.minX),
      height / ((roomView ? 118 : 137) + bounds.maxY - bounds.minY), roomView ? 2.85 : plazaView.zoom);
  }
}
