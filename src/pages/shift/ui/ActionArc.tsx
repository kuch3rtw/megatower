import { Button } from '../../../shared/ui/Button';

export function ActionArc() {
  return <div id="action-arc" role="group" aria-label="Действия" hidden>
    <svg className="arc-track" viewBox="0 0 220 116" aria-hidden="true">
      <defs>
        <linearGradient id="arc-ink">
          <stop stopColor="#67ffe3" /><stop offset=".5" stopColor="#daefff" /><stop offset="1" stopColor="#ffba58" />
        </linearGradient>
      </defs>
      <path d="M37 78 Q110 -30 183 78" stroke="#041320" strokeWidth="7" />
      <path d="M37 78 Q110 -30 183 78" stroke="url(#arc-ink)" strokeWidth="2" />
      <path d="M31 72 Q110 -39 189 72" stroke="url(#arc-ink)" strokeDasharray="1 5" strokeWidth="3" />
    </svg>
    <Button id="arc-walk">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M6 20C3 15 3 7 8 7c4 0 6 6 5 11zM7 23l7-2 1 4c0 4-6 5-7 1zM19 14C18 8 20 2 24 2c5 0 6 8 3 14zM18 17l8 2-1 4c-2 3-8 2-8-2z"/>
      </svg>
      <span>Идти</span>
    </Button>
    <Button id="arc-use">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M9 17V8a2 2 0 0 1 4 0v6-9a2 2 0 0 1 4 0v9-8a2 2 0 0 1 4 0v9-5a2 2 0 0 1 4 0v10l-3 6H12L4 16q-1-4 3-3zM12 29h10"/>
      </svg>
      <span id="arc-label"></span>
    </Button>
    <Button id="arc-dismiss" aria-label="Отменить выбор">
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M5 15 15 5" /></svg>
    </Button>
    <i aria-hidden="true" />
  </div>;
}
