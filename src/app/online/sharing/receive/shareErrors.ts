import { ShareError } from '../transport/ShareNode';

const TEXT: Record<ShareError['reason'], string> = {
  'not-shared': 'Eso ya no se comparte contigo.',
  busy: 'Está enviando muchas cosas. Vuelve a intentarlo en un momento.',
  'too-large': 'Eso es demasiado grande para compartirlo.',
  gone: 'Ya no está en la sesión.',
  failed: 'Ha llegado dañado. Vuelve a intentarlo.',
  timeout: 'No ha respondido. Vuelve a intentarlo.',
};

export function shareErrorText(error: unknown): string {
  return error instanceof ShareError ? TEXT[error.reason] : 'No se ha podido traer.';
}

/** What a failed pull tells the receiver; the error itself goes to the console, where its cause can be read. */
export function pullFailedText(error: unknown): string {
  console.error('[Atlas VTT Connect] Pull failed:', error);
  return shareErrorText(error);
}
