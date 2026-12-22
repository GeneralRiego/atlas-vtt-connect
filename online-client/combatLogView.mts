// online-client/combatLogView.mts
/**
 * The combat log on the join page: the second half of the log panel, beside the dice log. Every line is text the GM's
 * side wrote (`src/app/online/tools/combatLog.ts`), in the order it happened, so each round and turn heads its own lines;
 * the panel stays at the newest. A fight that starts while the panel is closed is what the panel opens on.
 */
import { mergeCombatLog, type CombatLogEntry } from '../src/app/online/tools/combatLog';

export type LogTab = 'dice' | 'combat';

export interface CombatLogViewOptions {
  panel: HTMLElement;
  list: HTMLElement;
  empty: HTMLElement;
  /** Each half of the panel with the button that shows it. */
  tabs: Record<LogTab, { button: HTMLButtonElement; body: HTMLElement }>;
}

export class CombatLogView {
  /** Newest first, as they come. */
  private entries: readonly CombatLogEntry[] = [];

  constructor(private readonly options: CombatLogViewOptions) {
    for (const tab of ['dice', 'combat'] as const) options.tabs[tab].button.addEventListener('click', () => this.show(tab));
    this.show('dice');
    this.render();
  }

  receive(entries: readonly CombatLogEntry[], replay: boolean): void {
    this.entries = replay ? entries : mergeCombatLog(this.entries, entries);
    if (!replay && this.options.panel.hidden && entries.some((entry) => entry.kind === 'start')) this.show('combat');
    // A player reading further up is left there.
    const { panel } = this.options;
    const atEnd = panel.scrollHeight - panel.scrollTop - panel.clientHeight < 40;
    this.render();
    if (atEnd) this.toNewest();
  }

  /** Scrolls the panel to the newest line, where the combat log is the half that shows. */
  toNewest(): void {
    const { panel, tabs } = this.options;
    if (!tabs.combat.body.hidden) panel.scrollTop = panel.scrollHeight;
  }

  show(shown: LogTab): void {
    for (const tab of ['dice', 'combat'] as const) {
      const { button, body } = this.options.tabs[tab];
      button.setAttribute('aria-pressed', String(tab === shown));
      body.hidden = tab !== shown;
    }
    this.options.panel.scrollTop = 0;
    this.toNewest();
  }

  private render(): void {
    const { list, empty } = this.options;
    empty.hidden = this.entries.length > 0;
    list.replaceChildren(...[...this.entries].reverse().map((entry) => {
      const item = document.createElement('li');
      item.className = `combat-line is-${entry.kind}`;
      item.textContent = entry.text;
      return item;
    }));
  }
}
