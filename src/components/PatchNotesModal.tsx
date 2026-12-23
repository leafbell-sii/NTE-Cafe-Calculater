import { useEffect } from 'react';
import { PATCH_NOTES } from '../data/patchNotes';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function PatchNotesModal({ open, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal patch-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="patch-notes-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="patch-notes-title">📋 패치노트</h2>
          <button className="modal-close" onClick={onClose} aria-label="패치노트 닫기">
            ✕
          </button>
        </div>
        <div className="modal-body">
          <ol className="patch-list">
            {PATCH_NOTES.map((note, idx) => (
              <li key={`${note.date}-${idx}`} className="patch-entry">
                <div className="patch-entry-head">
                  <span className="patch-date num">{note.date}</span>
                  <h3 className="patch-title">{note.title}</h3>
                </div>
                <ul className="patch-items">
                  {note.items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
