import { crawlPath } from './crawl-icon';
import { Button } from './Button';
import './action-arc.css';

// A cut-out visor and the two tails of Ren's scarf stay readable at 29px.
function StanceIcon() {
  return <svg className="stance" viewBox="0 0 36 36" aria-hidden="true">
    <g className="sit">
      <path d="M14 11Q12 4 19 4Q24 4 24 8L18 9L19 11L24 10L23 14L18 15Z
        M12 12L4 9L1 11L8 15ZM10 15L2 15L5 18Z
        M12 13L17 16L13 22L20 20Q23 19 23 22L21 30L25 32V33H16L18 25L10 28L6 24Z
        M7 27L12 30L5 33L2 31Z M18 16L21 17L26 15L28 18L22 20L16 19Z"/>
      <path d="M26 5L30 9L34 5V9L30 13L26 9Z"/>
    </g>
    <g className="rise">
      <path d="M11 8Q10 1 17 1Q22 1 22 5L16 6L17 8L22 7L21 11L15 12Z
        M11 10L4 8L1 10L8 13ZM9 13L2 14L5 17Z
        M12 11L18 14L17 21L21 30L25 32V34H17L13 24L9 33H3L6 30L9 21Z
        M19 14L22 18L26 16L28 19L21 22L18 19Z"/>
      <path d="M25 12L29 8L33 12V8L29 4L25 8Z"/>
    </g>
  </svg>;
}

export function ActionArc({ ren = false }: { ren?: boolean }) {
  const id = (name:string) => ren ? 'ren-'+name : name;
  const ink = 'url(#'+id('arc-ink')+')';
  return <div id={id("action-arc")} className={ren ? "action-arc ren-menu" : "action-arc"} role="group" aria-labelledby={id("arc-title")} aria-describedby={id("arc-hint")} hidden>
    <svg className="arc-track" viewBox="0 0 220 116" aria-hidden="true">
      <defs>
        <linearGradient id={id("arc-ink")} className="arc-ink">
          <stop stopColor="#67ffe3" /><stop offset=".5" stopColor="#daefff" /><stop offset="1" stopColor="#ffba58" />
        </linearGradient>
      </defs>
      <path d="M37 78 Q110 -30 183 78" stroke="#041320" strokeWidth="7" />
      <path d="M37 78 Q110 -30 183 78" stroke={ink} strokeWidth="2" />
      <path d="M31 72 Q110 -39 189 72" stroke={ink} strokeDasharray="1 5" strokeWidth="3" />
    </svg>
    <Button id={id("arc-walk")} className="arc-walk">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M6 20C3 15 3 7 8 7c4 0 6 6 5 11zM7 23l7-2 1 4c0 4-6 5-7 1zM19 14C18 8 20 2 24 2c5 0 6 8 3 14zM18 17l8 2-1 4c-2 3-8 2-8-2z"/>
      </svg>
      <span id={id("arc-walk-label")} className="arc-walk-label">Идти</span>
    </Button>
    {ren ? <Button id="ren-arc-cancel" className="arc-hide arc-cancel" aria-label="Отменить путь" hidden>
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="12"/><path d="M8 24 24 8"/>
      </svg>
      <span>Отменить</span>
    </Button> : <Button id="arc-hide" className="arc-hide" hidden>
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M3 16Q8 8 16 8Q24 8 29 16Q24 24 16 24Q8 24 3 16Z"/>
        <circle cx="16" cy="16" r="4"/>
        <path d="M5 5L27 27" stroke="#0a1c2a" strokeWidth="6"/>
        <path d="M5 5L27 27" strokeWidth="2.8"/>
      </svg>
      <span>Затаиться</span>
    </Button>}
    <Button id={id("arc-use")} className="arc-use">
      {ren ? <StanceIcon /> : <>
      <svg className="crawl" viewBox="0 0 32 32" aria-hidden="true">
        <path d={crawlPath} strokeWidth="2.8"/>
      </svg>
      <svg className="hand" viewBox="0 0 32 32" aria-hidden="true">
        <path d="M9 17V8a2 2 0 0 1 4 0v6-9a2 2 0 0 1 4 0v9-8a2 2 0 0 1 4 0v9-5a2 2 0 0 1 4 0v10l-3 6H12L4 16q-1-4 3-3zM12 29h10"/>
      </svg>
      <svg className="impact-icon" viewBox="0 0 20 20" aria-hidden="true">
        <path className="sound" d="M3 8h3l4-4v12l-4-4H3zM13 7q3 3 0 6M16 5q4 5 0 10"/>
        <path className="risk" d="M10 4v7m0 4v.5"/>
      </svg>
      </>}
      <span id={id("arc-label")} className="arc-label"></span>
    </Button>
    <div className="arc-heading">
      <span id={id("arc-title")} className="arc-title" />
      <span id={id("arc-hint")} className="arc-hint" />
      <Button id={id("arc-dismiss")} className="arc-dismiss" aria-label={ren ? "Закрыть" : "Отменить выбор"}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M5 15 15 5" /></svg>
      </Button>
    </div>
    <div className="arc-leader" aria-hidden="true" />
    <div className="arc-target" aria-hidden="true" />
  </div>;
}
