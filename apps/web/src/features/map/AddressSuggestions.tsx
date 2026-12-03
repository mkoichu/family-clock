import { useEffect, useState } from 'react';
import { useAddressSuggest } from './geocoder';

const MIN_CHARS = 3;
const PAUSE_MS = 300;

/** Google address suggestions under an address field; picking one replaces the field's text. */
export function AddressSuggestions({ text, onPick }: { text: string; onPick(address: string): void }) {
  const suggest = useAddressSuggest();
  // The saved or just-picked text needs no suggestions.
  const [settled, setSettled] = useState(text);
  const [found, setFound] = useState<{ for: string; list: string[] }>({ for: '', list: [] });
  const q = text.trim();
  const wanted = q.length >= MIN_CHARS && text !== settled;

  useEffect(() => {
    if (!wanted) return;
    let live = true;
    const id = setTimeout(() => {
      void suggest(q).then((list) => live && setFound({ for: q, list }));
    }, PAUSE_MS);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [q, wanted, suggest]);

  if (!wanted || found.for !== q || found.list.length === 0) return null;
  return (
    <div className="search-results card">
      {found.list.map((s) => (
        <button
          key={s}
          type="button"
          className="search-result"
          onClick={() => {
            setSettled(s);
            onPick(s);
          }}
        >
          <span aria-hidden="true">📍</span> {s}
        </button>
      ))}
    </div>
  );
}
