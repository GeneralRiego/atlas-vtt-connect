/**
 * The GM's panel in a fight: the players' own (`online-client/turnBarView.mts`) at the foot of Atlas's map, on the turn
 * of a token the GM plays. An attack asks for its target, picked on the map before Atlas hears the click.
 */
import { TargetPrompt, TurnBarView } from '../../../../online-client/turnBarView.mts';
import type { FightSurface } from '../../../connect/stockFight';
import type { GmTurn, GmTurnCalls, GmTurnPanel } from '../tools/TurnHost';

export interface GmFightPanelOptions extends GmTurnCalls {
  /** Where the panel of a view goes; null where the view is gone. */
  surface(viewId: string): FightSurface | null;
}

export class GmFightPanel implements GmTurnPanel {
  private readonly root = createDiv({ cls: 'atlas-connect-fight' });
  private readonly bar: TurnBarView;
  private readonly targets: TargetPrompt;
  private turn: GmTurn | null = null;
  private surface: FightSurface | null = null;

  constructor(private readonly options: GmFightPanelOptions) {
    const prompt = this.root.createDiv({ cls: 'target-prompt', attr: { role: 'status' } });
    prompt.hidden = true;
    prompt.createSpan({ text: 'Elige un objetivo: pulsa su token en el mapa.' });
    const noneButton = prompt.createEl('button', { text: 'Sin objetivo' });
    const cancelButton = prompt.createEl('button', { text: 'Cancelar' });
    this.targets = new TargetPrompt({
      root: prompt, noneButton, cancelButton,
      onChange: (waiting) => { this.surface?.root.toggleClass('atlas-connect-is-targeting', waiting); },
    });
    this.bar = new TurnBarView({
      root: this.root.createDiv({ cls: 'turn-bar', attr: { role: 'group', 'aria-label': 'Combate' } }),
      act: (_sceneId, tokenId, act) => {
        this.targets.close();
        options.act(tokenId, act);
      },
      roll: (tokenId, roll, _attack, pool, side) => this.targets.ask((targetId) => options.roll(tokenId, roll, pool, side, targetId)),
      setUsed: () => undefined,
      tokenName: (tokenId) => this.turn?.sheets.find((sheet) => sheet.tokenId === tokenId)?.name ?? 'Sin nombre',
      round: () => this.turn?.round ?? null,
    });
  }

  show(turn: GmTurn | null): void {
    const acting = (shown: GmTurn | null): string => JSON.stringify([shown?.state.sceneId, shown?.round, shown?.state.tokens.map((token) => token.tokenId)]);
    // An attack half asked for goes with the turn it was of.
    if (acting(turn) !== acting(this.turn)) this.targets.close();
    this.turn = turn;
    this.place(turn ? this.options.surface(turn.viewId) : null);
    this.bar.setSheets(turn?.sheets ?? []);
    this.bar.receive(turn?.state ?? null);
  }

  dispose(): void {
    this.show(null);
  }

  private place(surface: FightSurface | null): void {
    const before = this.surface?.root;
    // The view's own, read afresh: its renderer may be another by now.
    if (surface?.root !== before) {
      this.targets.close();
      before?.removeEventListener('pointerdown', this.pick, { capture: true });
      before?.removeClass('atlas-connect-fight-host');
      this.root.remove();
      surface?.root.addEventListener('pointerdown', this.pick, { capture: true });
      surface?.root.addClass('atlas-connect-fight-host');
      surface?.root.append(this.root);
    }
    this.surface = surface;
  }

  private readonly pick = (event: PointerEvent): void => {
    if (event.button !== 0 || !(event.target as Element).matches('canvas')) return;
    const tokenId = this.surface?.tokenAt(event.clientX, event.clientY) ?? null;
    if (tokenId === null || !this.targets.pick(tokenId)) return;
    // The click was a target's: Atlas neither selects nor drags the token.
    event.preventDefault();
    event.stopPropagation();
  };
}
