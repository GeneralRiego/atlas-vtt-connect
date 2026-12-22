import React, { useState } from 'react';
import { Button } from '../../../../ui/primitives/Button';
import type { PeopleBook } from '../PeopleBook';

export const ADD_PERSON_HINT = 'Añade a alguien por su nombre antes de coincidir, para prepararle notas. No recibe nada hasta que lo enlaces con la persona que entre.';

/** A name field and Add: the person is kept as someone not met yet. A taken or invalid name is explained, never changed. */
export function AddPersonForm({ people }: { people: Pick<PeopleBook, 'addPlaceholder'> }): React.ReactElement {
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const add = (): void => {
    if (!name.trim()) return;
    const result = people.addPlaceholder(name);
    setProblem(result);
    if (!result) setName('');
  };
  return (
    <div className="atlas-people__add">
      <div className="atlas-people__row">
        <input
          className="atlas-people__name"
          value={name}
          placeholder="Añadir una persona por su nombre"
          aria-label="Nombre de la persona que añades"
          onChange={(event) => { setName(event.target.value); setProblem(null); }}
          onKeyDown={(event) => { if (event.key === 'Enter') add(); }}
        />
        <Button variant="cta" onClick={add} disabled={!name.trim()}>Añadir</Button>
      </div>
      <span className="atlas-people__hint">{ADD_PERSON_HINT}</span>
      {problem && <span className="atlas-people__problem" role="alert">{problem}</span>}
    </div>
  );
}
