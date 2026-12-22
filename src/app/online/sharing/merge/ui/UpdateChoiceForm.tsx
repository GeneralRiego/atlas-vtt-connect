import React, { useState } from 'react';
import { Button } from '../../../../ui/primitives/Button';
import type { UpdateChoice } from '../../receive/PulledItems';
import { LabelledCheck } from '../../ui/LabelledCheck';
import type { AskResult } from '../noteUpdate';

const CHOICES: ReadonlyArray<{ choice: UpdateChoice; label: string }> = [
  { choice: 'both', label: 'Conservar las dos' },
  { choice: 'mine', label: 'Conservar la mía' },
  { choice: 'theirs', label: 'Usar la suya' },
  { choice: 'resolve', label: 'Resolver conflictos' },
  { choice: 'auto', label: 'Combinar automáticamente' },
];

export function UpdateChoiceForm({ title, personName, onAnswer }: { title: string; personName: string; onAnswer: (answer: AskResult) => void }): React.ReactElement {
  const [remember, setRemember] = useState(false);
  const [silent, setSilent] = useState(false);
  return (
    <div className="atlas-merge-choice">
      <h3 className="atlas-merge-choice__title">{`${title} ha cambiado en los dos lados`}</h3>
      <p className="atlas-merge-choice__help">{`Has editado tu copia y ${personName} ha cambiado la suya desde la última vez que la trajiste.`}</p>
      <LabelledCheck label="Recordar para esta nota" checked={remember} onChange={() => setRemember(!remember)} />
      <LabelledCheck label="Guardar las combinaciones automáticas sin mostrarlas" checked={silent} onChange={() => setSilent(!silent)} />
      <div className="modal-button-container atlas-merge-choice__actions">
        {CHOICES.map(({ choice, label }) => (
          <Button key={choice} variant={choice === 'resolve' ? 'cta' : 'default'} onClick={() => onAnswer({ choice, remember, silent })}>{label}</Button>
        ))}
      </div>
    </div>
  );
}
