import type { Chef } from './chef';
import type { Visit } from './guest';

const menu = [
  {name:'Мисо', price:16, rate:1, patience:54},
  {name:'Сио', price:12, rate:1.2, patience:38},
  {name:'Тантан', price:22, rate:.85, patience:65},
];
const names = ['Аки','Юи','Кай','Мэй','Рику','Сора','Нао'];
export const prepCost = 4;
export const upgrades = {equipment:40, tea:32};
type Upgrade = keyof typeof upgrades;
type Ticket = {
  visit?: Visit; guest:string; dish:typeof menu[number]; seated:boolean; remaining:number; prepared:boolean; parallel:boolean;
};
type Account = {cash:number; equipment:boolean; tea:boolean};
const key = 'komachi.lab.account.v1';

export class Service {
  account: Account = {cash:0,equipment:false,tea:false};
  orders: Ticket[] = [];
  active?: Ticket;
  next?: Ticket;
  served = 0;
  lost = 0;
  message = 'Тапните гостя, затем плиту для быстрой варки';
  walker?: Visit;
  private serial = 0;
  private arrival = 0;
  private delay = 5;

  constructor(private storage: () => Pick<Storage,'getItem'|'setItem'> = () => localStorage) {
    try {
      const data = JSON.parse(storage().getItem(key) ?? 'null');
      if (Number.isSafeInteger(data?.cash) && data.cash >= 0 &&
          typeof data.equipment === 'boolean' && typeof data.tea === 'boolean') {
        this.account = data;
      }
    } catch { /* Continue without a saved account. */ }
  }

  private save() {
    try {
      this.storage().setItem(key,JSON.stringify(this.account));
    } catch { this.message += ' · Без сохранения'; }
  }

  buy(upgrade: Upgrade) {
    if (this.account[upgrade] || this.account.cash < upgrades[upgrade]) return;
    this.account.cash -= upgrades[upgrade];
    this.account[upgrade] = true;
    if (upgrade === 'tea') {
      for (const ticket of this.orders) ticket.remaining += 15;
    }
    this.message = upgrade === 'tea' ? 'Гости готовы ждать на 15 с дольше' : 'Кухня работает на 20% быстрее';
    this.save();
  }

  prepare(ticket: Ticket) {
    if (!this.orders.includes(ticket) || ticket === this.active || ticket.prepared || this.account.cash < prepCost) return;
    ticket.parallel = false;
    ticket.prepared = true;
    this.account.cash -= prepCost;
    this.message = ticket.guest + ' · Овощи готовы, мойку пропускаем';
    this.save();
  }

  // Preserve arrival order so cancelling a priority restores the original queue.
  get queue() {
    const rank = (ticket: Ticket) => ticket === this.active ? 0 : ticket === this.next ? 1 : 2;
    return [...this.orders].sort((a,b) => rank(a)-rank(b));
  }

  prioritize(ticket: Ticket) {
    if (!this.orders.includes(ticket) || this.active === ticket) return;
    this.next = this.next === ticket ? undefined : ticket;
    this.message = this.next ? ticket.guest + ' · ' + ticket.dish.name + ' следующим' : 'Рэн готовит по очереди';
  }

  selectGuest(visit: Visit) {
    const ticket = this.orders.find(t => t.visit === visit);
    if (!ticket) this.message = 'Гость уже получил заказ';
    else if (ticket === this.active) this.message = ticket.guest + ' · Рэн уже готовит ' + ticket.dish.name;
    else this.prioritize(ticket);
  }

  boilTarget(chef: Chef) {
    return this.next ?? (this.active && chef.canStartBoil ? this.active :
      this.orders.find(t => t !== this.active));
  }

  startBoil(chef: Chef) {
    const ticket = this.boilTarget(chef);
    if (!ticket) {
      this.message = this.active ? 'Варка уже началась' : 'Ждём заказ';
      return;
    }
    if (ticket.prepared) {
      this.message = ticket.guest + ' · Овощи уже готовы';
      return;
    }
    ticket.parallel = true;
    if (ticket !== this.active) this.next = ticket;
    this.message = ticket.guest + ' · Рэн вымоет овощи во время варки';
  }

  get rate() { return this.account.equipment ? 1.2 : 1; }

  private add(visit?: Visit) {
    const seated = !!visit;
    const dish = menu[this.serial % menu.length];
    const guest = names[this.serial++ % names.length];
    this.orders.push({visit,guest,dish,seated,prepared:false,parallel:false,
      remaining:dish.patience + (seated ? 16 : 0) + (this.account.tea ? 15 : 0)});
  }

  private remove(ticket: Ticket) {
    this.orders.splice(this.orders.indexOf(ticket),1);
    if (ticket === this.next) this.next = undefined;
  }

  // The door and the narrow aisle can accommodate only one walker at a time.
  private advanceHall(seconds: number, visitors: Visit[]) {
    for (const ticket of this.orders) {
      if (ticket.visit && !ticket.visit.available) {
        ticket.visit = undefined;
        ticket.seated = false;
      }
    }
    if (!this.walker?.active) {
      this.walker = visitors.find(v => v.departing) ?? visitors.find(v => v.active);
    }
    for (const visit of visitors) {
      if (!visit.active || visit === this.walker) visit.tick(seconds);
      if (this.orders.length < 3 && visit.hasOrder && !this.orders.some(t => t.visit === visit)) this.add(visit);
    }
    if (!this.walker?.active || this.walker.betweenVisits) this.walker = undefined;
  }

  tick(seconds: number, chef: Chef, ...visitors: Visit[]) {
    this.advanceHall(seconds,visitors);
    if (!this.serial) return;
    this.arrival -= seconds;
    const takeawayLimit = 3 - visitors.filter(v => v.available).length;
    if (this.arrival <= 0 && this.orders.filter(t => !t.seated).length < takeawayLimit) {
      this.add();
      this.arrival = 30;
    }

    for (const ticket of [...this.orders]) {
      ticket.remaining -= seconds;
      if (ticket.remaining > 0 || ticket === this.active) continue;
      ticket.visit?.leave();
      this.remove(ticket);
      this.lost++;
      this.message = ticket.guest + ' не дождался заказа · Потеряно ' + ticket.dish.price + ' CR';
    }

    if (!this.active) {
      const ticket = this.next ?? this.orders[0];
      if (!ticket || (ticket.visit && !ticket.visit.hasOrder)) return;
      this.delay -= seconds;
      if (!this.next && this.delay > 0) return;
      this.active = ticket;
      this.next = undefined;
    }
    const ticket = this.active;
    if (ticket.visit && !ticket.visit.hasOrder) return;
    const before = chef.servings;
    chef.prepared = ticket.prepared;
    chef.parallel = ticket.parallel;
    chef.tick(seconds * ticket.dish.rate * this.rate);
    if (chef.servings === before) return;

    ticket.visit?.serve();
    const late = ticket.remaining < 0;
    const payment = ticket.dish.price / (late ? 2 : 1);
    this.account.cash += payment;
    this.served++;
    this.message = ticket.guest + ' · +' + payment + ' CR' + (late ? ' · Опоздание, скидка 50%' : ' · Подано вовремя');
    this.remove(ticket);
    this.active = undefined;
    this.delay = 2;
    this.save();
  }
}
