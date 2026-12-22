import { showConfirmNotice } from '../../../ui/confirmNotice';
import type { PushRequest } from '../../shareSessionStore';

/** The prompt's line: "Ana is sending you a note: Cellar." */
export function pushPromptText(push: Pick<PushRequest, 'kind' | 'title'>, personName: string): string {
  return `${personName} te envía ${push.kind === 'map' ? 'un mapa' : 'una nota'}: ${push.title}`;
}

/** "Ana is sending you a note: Cellar" with Allow and Decline, until answered. Names are text, never HTML. */
export function showPushPrompt(push: PushRequest, personName: string, answer: (pull: boolean) => void): { hide(): void } {
  return showConfirmNotice({
    text: (line) => line.setText(pushPromptText(push, personName)),
    answers: [
      { label: 'Permitir', cta: true, run: () => answer(true) },
      { label: 'Rechazar', run: () => answer(false) },
    ],
  });
}
