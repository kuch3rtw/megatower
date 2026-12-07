import { advanceStory, evaluateStory, startStory, type DialogueCursor, type StoryProgress } from '../../../entities/story';
import {
  campaignVisitorPlan, counterSlots, furnitureApproachId, groupCounter, groupRooms, initial, projectFurniturePurchase,
  type CounterPlacement, type FurnitureSprite, type Game, type Shop
} from '../../../entities/tower';
import { chapter01, type ChapterFact, type StoryUnlock } from '../config/chapter-01';
import { chapter01Balance } from '../config/chapter-01-balance';

export type StoryGame = Game & {
  story?: StoryProgress<StoryUnlock>;
  expansionBoothClaimed?: true;
  servedByBusiness?: Record<string, number>;
};

export function newStoryGame(): StoryGame {
  return reconcileStory({ ...initial(), shops: [], story: startStory<StoryUnlock>(chapter01) });
}

export function hasStoryUnlock(game: StoryGame, id: StoryUnlock) {
  return !game.story || game.story.unlocks.includes(id);
}

export function canBuildStoryVenue(game: StoryGame, kind: number) {
  return !game.story || (kind === 0 && hasStoryUnlock(game, 'build-ramen')
    && (!game.shops.some(room => room.kind === 0) || hasStoryUnlock(game, 'expand-ramen')));
}

export function canBuyStoryFurniture(game: StoryGame, kind: number, name: FurnitureSprite) {
  return !game.story || (kind === 0 && hasStoryUnlock(game, 'ramen-furniture')
    && (ramenServed(game) > 0 || name === 'booth'));
}

export function storyCoversFurniture(game: StoryGame, kind: number, name: FurnitureSprite) {
  const objective = game.story?.objective;
  return kind === 0 && name === 'booth' && objective?.id === 'expand-ramen' && !objective.completed
    && !game.expansionBoothClaimed;
}

export function projectStoryFurniturePurchase(game: StoryGame, shop: Shop, name: FurnitureSprite, placement: CounterPlacement) {
  const covered = storyCoversFurniture(game, shop.kind, name);
  const next = projectFurniturePurchase(game, shop, name, placement, { waivePrice: covered });
  return next && covered ? { ...next, expansionBoothClaimed: true as const } : next;
}

export function canSpendOnDevelopment(game: StoryGame) {
  return !game.story || ramenServed(game) > 0;
}

export function storyRamen(game: StoryGame) {
  return groupRooms(game.shops).find(group => group[0].kind === 0);
}

function ramenServed(game: StoryGame) {
  const business = game.shops.find(room => room.kind === 0)?.businessId;
  return business ? game.servedByBusiness?.[business] ?? 0 : 0;
}

export function accessibleRamen(game: StoryGame, plan = campaignVisitorPlan(game)) {
  const ramen = storyRamen(game);
  if (!ramen || !plan) return null;
  const seats = plan.visits.filter(visit => ramen.includes(visit.shop) && visit.slot.pose === 'seated' && visit.slot.action === 'eat');
  const { shop, placement } = groupCounter(ramen);
  const worker = counterSlots(placement).find(slot => slot.role === 'worker');
  if (!worker || !plan.approaches.has(furnitureApproachId(shop, worker.approach))) return null;
  return { seats, workerRoom: shop, worker };
}

function measure(game: StoryGame, fact: ChapterFact) {
  switch (fact) {
    case 'ramen-built': return { current: Number(game.shops.some(shop => shop.kind === 0)), target: 1 };
    case 'ramen-equipped': return { current: accessibleRamen(game)?.seats.length ?? 0, target: chapter01Balance.openingSeats };
    case 'first-customer-served': return { current: ramenServed(game), target: 1 };
    case 'ramen-visited': return { current: ramenServed(game), target: chapter01Balance.visitorsBeforeExpansion };
    case 'ramen-capacity': return { current: accessibleRamen(game)?.seats.length ?? 0, target: chapter01Balance.expandedSeats };
  }
}

function isTrue(game: StoryGame, fact: ChapterFact) {
  const { current, target } = measure(game, fact);
  return current >= target;
}

export function reconcileStory(game: StoryGame): StoryGame {
  if (!game.story) return game;
  const previous = game.story;
  const progress = previous.objective?.id === 'first-customer' && previous.objective.completed
    ? { ...previous, objective: { id: 'serve-ramen', completed: false } }
    : previous;
  const story = evaluateStory(chapter01, progress, fact => isTrue(game, fact));
  const { objective } = story;
  if (objective?.id === 'expand-ramen' && !objective.completed && isTrue(game, 'ramen-capacity')) {
    return { ...game, story: { ...story, objective: { ...objective, completed: true } } };
  }
  return story === game.story ? game : { ...game, story };
}

export function advanceTowerDialogue(game: StoryGame, cursor: DialogueCursor): StoryGame {
  if (!game.story) return game;
  const story = advanceStory(chapter01, game.story, cursor);
  return story === game.story ? game : { ...game, story };
}

export function recordBusinessVisit(game: StoryGame, shop: Shop): StoryGame {
  const id = shop.businessId;
  if (!game.story || !id) return game;
  return { ...game, servedByBusiness: { ...game.servedByBusiness, [id]: (game.servedByBusiness?.[id] ?? 0) + 1 } };
}

export function needsFirstCustomer(game: StoryGame) {
  return Boolean(game.story && hasStoryUnlock(game, 'open-ramen') && ramenServed(game) === 0);
}

export function needsStoryCustomer(game: StoryGame) {
  return Boolean(game.story && hasStoryUnlock(game, 'open-ramen')
    && ramenServed(game) < chapter01Balance.visitorsBeforeExpansion);
}

export function getStoryDialogue(game: StoryGame) {
  const cursor = game.story?.active;
  const scene = cursor && chapter01.scenes.find(item => item.id === cursor.scene);
  const line = cursor && scene?.lines[cursor.line];
  if (!cursor || !scene || !line) return undefined;
  return { cursor, character: chapter01.characters[line.character], text: line.text, total: scene.lines.length };
}

export function getStoryObjective(game: StoryGame) {
  const objective = game.story?.objective;
  if (!objective) return undefined;
  const definition = chapter01.objectives[objective.id];
  if (!definition) return undefined;
  const { title, description, goal } = definition;
  const { current, target } = measure(game, goal);
  return { title, description, goal, completed: objective.completed || current >= target, current: Math.min(current, target), target };
}
