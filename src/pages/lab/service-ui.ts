import { Service, upgrades, prepCost } from './service';

export function servicePanel(service: Service, refresh: () => void, updateMarkers: () => void) {
  const panel = document.getElementById('service')!;
  const dialog = document.querySelector<HTMLDialogElement>('#business')!;
  const manage = document.getElementById('manage')!;
  const feedback = document.getElementById('feedback')!;
  const brief = document.getElementById('brief')!;
  const tickets = document.getElementById('tickets')!;
  const times: {normal?:number; prepared?:number} = {};
  const slots = Array.from({length:3}, () => {
    const compact = document.createElement('button');
    const dish = document.createElement('small');
    const timer = document.createElement('small');
    compact.append(dish,timer);
    brief.append(compact);
    const card = document.createElement('div');
    const order = document.createElement('button');
    const title = document.createElement('small');
    const info = document.createElement('small');
    const state = document.createElement('small');
    const duration = document.createElement('small');
    const prep = document.createElement('button');
    order.append(title,info,duration,state);
    card.append(order,prep);
    tickets.append(card);
    prep.title = 'Взять готовые овощи и пропустить холодильник и мойку';
    return {card,order,title,info,duration,state,prep,compact,dish,timer};
  });

  slots.forEach(({order,prep,compact},i) => {
    compact.onclick = order.onclick = () => { service.prioritize(service.queue[i]); update(); };
    prep.onclick = () => { service.prepare(service.queue[i]); update(); summary(); };
  });

  function summary() {
    document.getElementById('summary')!.textContent = 'Касса · ' + service.account.cash + ' CR';
    document.getElementById('totals')!.textContent = 'За смену подано ' + service.served + ' · Ушли без заказа ' + service.lost;
    for (const id of ['tea','equipment'] as const) {
      const button = document.querySelector<HTMLButtonElement>('#'+id)!;
      button.disabled = service.account[id] || service.account.cash < upgrades[id];
      button.classList.toggle('owned',service.account[id]);
      button.onclick = () => {
        service.buy(id);
        summary();
        refresh();
      };
    }
  }
  function openOrders() {
    summary();
    dialog.showModal();
  }
  manage.onclick = openOrders;

  function update() {
    updateMarkers();
    const set = (element: HTMLElement, value: string) => {
      if (element.textContent !== value) element.textContent = value;
    };
    set(manage,'Заказы ↗\n' + service.account.cash + ' CR');
    set(feedback,service.orders.length || service.served ? service.message : 'Для перестановки удерживайте предмет');
    const queue = service.queue;
    slots.forEach(({card,order,title,info,duration,state,prep,compact,dish,timer},i) => {
      const ticket = queue[i];
      if (compact.hidden !== !ticket) compact.hidden = card.hidden = !ticket;
      if (!ticket) return;
      const active = ticket === service.active;
      const priority = ticket === service.next;
      const left = Math.ceil(ticket.remaining);
      set(title,ticket.guest + ' · ' + (ticket.visit ? 'Стул ' + (ticket.visit.index+1) : 'С собой'));
      set(info,ticket.dish.name + ' · ' + ticket.dish.price + ' CR');
      const base = ticket.prepared ? times.prepared : times.normal;
      set(duration,ticket.parallel ? 'Варка + овощи' : base ? 'Готовка ≈' + Math.round(base/ticket.dish.rate) + ' с' : 'Нет пути');
      set(state,(active ? 'Готовим' : priority ? 'Далее' : 'Ждёт') + (left > 0 ? ' · ' + left + ' с' : ' · −50%'));
      set(dish,ticket.dish.name + ' · ' + (left > 0 ? left + ' с' : '−50%'));
      set(timer,(active ? 'Рэн' : priority ? 'Далее' : ticket.guest) + ' · ' + (ticket.parallel ? 'Варка' : ticket.dish.price + ' CR'));
      const description = [title.textContent,info.textContent,duration.textContent,state.textContent].join(' · ');
      if (compact.title !== description) {
        compact.title = description;
        compact.setAttribute('aria-label',description);
      }
      if (compact.disabled !== active) compact.disabled = order.disabled = active;
      if (compact.getAttribute('aria-pressed') !== String(priority)) {
        compact.setAttribute('aria-pressed',String(priority));
        order.setAttribute('aria-pressed',String(priority));
      }
      dish.classList.toggle('urgent',left <= 15);
      state.classList.toggle('urgent',left <= 15);
      set(prep,ticket.prepared ? 'Овощи ✓' : active ? 'В работе' : 'Овощи −' + prepCost + ' CR');
      const unavailable = active || ticket.prepared || service.account.cash < prepCost;
      if (prep.disabled !== unavailable) prep.disabled = unavailable;
    });
  }
  return {update,dialog,panel,times,openOrders};
}
