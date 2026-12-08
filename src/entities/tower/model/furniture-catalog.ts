import { catalog } from './venue-catalog';
import { businessLevel, groupRooms } from './engine';
import { sameCell } from './grid';
import type { Cell, CounterPlacement, Game, Shop } from './types';
import { canFitFurniture, groupCounter, placedFurniture, roomFurniture } from './room-grid';
import { roomEdges } from './room-edges';
import { campaignVisitorPlan, furnitureApproachId, hasClearOpening, preservesPublicAccess } from './visitor-routes';
import { furnitureOffers, type Product } from './furniture-products';


export function projectFurniturePurchase(game: Game, cell: Cell, name: Product['name'], placement: CounterPlacement, options?: { waivePrice: boolean }) {
  const groups = groupRooms(game.shops);
  const group = groups.find(rooms => rooms.some(room => sameCell(room, cell)));
  const shop = group?.find(room => sameCell(room, cell));
  const offer = shop && furnitureOffers(shop).find(item => item.name === name);
  if (!shop || !group || !offer) return null;
  const price = options?.waivePrice ? 0 : offer.price;
  if (game.cash < price) return null;
  if (businessLevel(group) < (offer.requiresLevel ?? 1)) return null;
  const furniture = roomFurniture(shop, group.indexOf(shop));
  if (furniture.filter(item => item.name === name).length >= offer.limit) return null;
  const obstacles = furniture.map(item => item.footprint);
  if (catalog[shop.kind].sharedCounter) {
    const counter = groupCounter(group);
    if (counter.shop === shop) obstacles.push(counter.footprint);
  }
  const instances = { ...shop.transferredFurniture };
  const prefix = `bought:${shop.x}:${shop.y}:${name}`;
  let index = 1;
  while (game.shops.some(room => room.transferredFurniture?.[`${prefix}:${index}`])) index++;
  const id = `${prefix}:${index}`;
  instances[id] = { name, base: offer.base, baseStops: offer.baseStops, placement, paid: price };
  const piece = placedFurniture(id, instances[id]);
  if (!canFitFurniture(piece.footprint, obstacles)) return null;

  const before = campaignVisitorPlan(game);
  const next = { ...game, cash: game.cash - price,
    shops: game.shops.map(room => room === shop ? { ...room, transferredFurniture: instances } : room) };
  const after = campaignVisitorPlan(next, before?.entry);
  if (!after || !preservesPublicAccess(game, next, before?.entry)
    || piece.stops.some(stop => !after.approaches.has(furnitureApproachId(shop, stop)))
    || [...before?.approaches ?? []].some(stop => !after.approaches.has(stop))) return null;

  const edges = roomEdges(game);
  const nextEdges = roomEdges(next);
  for (const [edgeKey, edge] of edges) {
    const nextEdge = nextEdges.get(edgeKey);
    if (edge.opening && nextEdge && hasClearOpening(game, edge) && !hasClearOpening(next, nextEdge)) return null;
  }
  return next;
}

export function resaleValue(shop: Shop, id: string) {
  return Math.floor((shop.transferredFurniture?.[id]?.paid ?? 0) / 2);
}

export function projectFurnitureSale(game: Game, cell: Cell, id: string) {
  const group = groupRooms(game.shops).find(rooms => rooms.some(room => sameCell(room, cell)));
  const shop = group?.find(room => sameCell(room, cell));
  if (!shop || !group || !roomFurniture(shop, group.indexOf(shop)).some(item => item.id === id)) return null;
  const instances = { ...shop.transferredFurniture };
  const template = { ...shop.furniture };
  if (instances[id]) delete instances[id];
  else template[id] = null;
  return { ...game, cash: game.cash + resaleValue(shop, id),
    shops: game.shops.map(room => room === shop ? { ...room, transferredFurniture: instances, furniture: template } : room) };
}
