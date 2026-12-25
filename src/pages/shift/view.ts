import { createSurfaceLayer } from './render/surface';
import { createGeometryLayer } from './render/geometry';
import { createPaintLayer } from './render/paint';
import { createConesLayer } from './render/cones';
import { createAssetsLayer } from './render/assets';
import { createRoutesLayer } from './render/routes';
import { createWorkshopLayer } from './render/workshop';
import { createDoorsLayer } from './render/doors';
import { createCargoLayer } from './render/cargo';
import { createInputLayer } from './render/input';
import { createBackdropLayer } from './render/backdrop';
import { createFixturesLayer } from './render/fixtures';
import { createActorsLayer } from './render/actors';
import { createSensorsLayer } from './render/sensors';
import { createLiftLayer } from './render/lift';
import { createHatchLayer } from './render/hatch';
import { createEquipmentLayer } from './render/equipment';
import { createBayLayer } from './render/bay';
import { createWarehouseLayer } from './render/warehouse';
import { createLevelsLayer } from './render/levels';
import { createSceneLayer } from './render/scene';

export function createView(canvas: HTMLCanvasElement) {
  const surfaceLayer = createSurfaceLayer(canvas);
  const geometryLayer = createGeometryLayer(surfaceLayer);
  const paintLayer = createPaintLayer(surfaceLayer, geometryLayer);
  const conesLayer = createConesLayer(surfaceLayer);
  const assets = createAssetsLayer(surfaceLayer, paintLayer, conesLayer);
  const routesLayer = createRoutesLayer(surfaceLayer, paintLayer, conesLayer);
  const workshopLayer = createWorkshopLayer(surfaceLayer, paintLayer);
  const doorsLayer = createDoorsLayer({ surfaceLayer, workshopLayer, paintLayer, assets, geometryLayer });
  const cargoLayer = createCargoLayer({ surfaceLayer, workshopLayer, paintLayer, assets, geometryLayer });
  const inputLayer = createInputLayer({ geometryLayer, surfaceLayer, workshopLayer, assets, cargoLayer });
  const backdropLayer = createBackdropLayer(surfaceLayer, paintLayer, assets);
  const fixturesLayer = createFixturesLayer({ surfaceLayer, paintLayer, workshopLayer, assets, geometryLayer, cargoLayer });
  const actorsLayer = createActorsLayer({ surfaceLayer, paintLayer, conesLayer, assets, geometryLayer, fixturesLayer });
  const sensorsLayer = createSensorsLayer(surfaceLayer, assets, paintLayer);
  const liftLayer = createLiftLayer(surfaceLayer, paintLayer, assets);
  const hatchLayer = createHatchLayer({ workshopLayer, surfaceLayer, assets, conesLayer });
  const equipmentLayer = createEquipmentLayer({ surfaceLayer, assets, workshopLayer, fixturesLayer, paintLayer });
  const bayLayer = createBayLayer({
    surfaceLayer, conesLayer, routesLayer, hatchLayer, equipmentLayer, assets, workshopLayer,
    paintLayer, fixturesLayer, geometryLayer, backdropLayer, actorsLayer, doorsLayer,
  });
  const warehouseLayer = createWarehouseLayer({
    surfaceLayer, backdropLayer, workshopLayer, assets, paintLayer, elevator: liftLayer, geometryLayer,
    doorsLayer, cargoLayer, routesLayer, sensorsLayer, fixturesLayer, hatchLayer, actorsLayer,
  });
  const levelsLayer = createLevelsLayer({
    surfaceLayer, backdropLayer, workshopLayer, assets, bayLayer, doorsLayer, warehouseLayer
  });
  const sceneLayer = createSceneLayer({
    surfaceLayer, workshopLayer, levelsLayer, backdropLayer, warehouseLayer, doorsLayer,
    bayLayer, routesLayer, geometryLayer, actorsLayer, paintLayer,
  });

  return {
    camera: surfaceLayer.camera,
    screen: surfaceLayer.screen,
    floor: surfaceLayer.floor,
    resize: surfaceLayer.resize,
    ...inputLayer,
    hitRen: assets.silhouette.hit,
    renAnchor: assets.silhouette.anchor,
    draw(...args: Parameters<typeof sceneLayer.draw>) {
      assets.silhouette.clear();
      sceneLayer.draw(...args);
    },
    async preload(signal: AbortSignal) {
      await assets.preload(signal);
      signal.throwIfAborted();
      sensorsLayer.prepareSensors();
    },
  };
}
