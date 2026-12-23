import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GmFightPanel } from '../../../src/app/online/gm-ui/GmFightPanel';
import type { GmTurn } from '../../../src/app/online/tools/TurnHost';

const turn = (tokenId = 'goblin'): GmTurn => ({
  viewId: 'v', round: 1,
  state: { sceneId: 's', active: true, tokens: [{ tokenId, turn: true, canEnd: true, initiative: false, action: 1, bonus: 1, reaction: 1, left: 9, speed: 9 }] },
  sheets: [{ tokenId, name: 'Goblin', resources: [], sheet: { sections: [{ title: 'Acciones', items: [{ name: 'Cimitarra', desc: 'Ataque: +4. Daño: 1d6+2.' }] }] } as never }],
});

describe('the GM’s panel in a fight', () => {
  const act = vi.fn(); const roll = vi.fn(); const atlas = vi.fn();
  let root: HTMLElement; let canvas: HTMLElement;
  const click = (element: HTMLElement): void => { element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 5 })); };
  const press = (name: string): void => root.querySelector<HTMLElement>(`[data-act="${name}"]`)!.click();
  beforeEach(() => {
    for (const mock of [act, roll, atlas]) mock.mockClear();
    root = document.body.createDiv();
    canvas = root.createEl('canvas');
    canvas.addEventListener('pointerdown', atlas);
  });

  it('attacks the token picked on the map, whose click Atlas does not hear, and leaves nothing behind', () => {
    let under: string | null = 'bram';
    const panel = new GmFightPanel({ act, roll, surface: () => ({ root, tokenAt: () => under }) });
    panel.show(turn());
    expect(root.textContent).toContain('Goblin');
    click(canvas);
    expect(atlas).toHaveBeenCalledTimes(1);
    press('card-weapons-0-advantage');
    under = null;
    click(canvas);
    // Beside a token the map is Atlas's, to pan while choosing.
    expect(atlas).toHaveBeenCalledTimes(2);
    expect(roll).not.toHaveBeenCalled();
    under = 'bram';
    click(canvas);
    expect(atlas).toHaveBeenCalledTimes(2);
    expect(roll.mock.calls).toEqual([['goblin', expect.objectContaining({ kind: 'text', text: '+4' }), 'action', 'advantage', 'bram']]);
    // The next one's turn forgets an attack half asked for.
    press('card-weapons-0');
    panel.show(turn('orc'));
    click(canvas);
    expect(roll).toHaveBeenCalledTimes(1);
    press('end');
    expect(act.mock.calls).toEqual([['orc', { act: 'end' }]]);
    panel.dispose();
    expect(root.children).toHaveLength(1);
    expect(root.className).toBe('');
  });
});
