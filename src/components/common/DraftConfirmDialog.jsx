import React, { useEffect } from 'react';
import { AlertTriangle, Save, Trash2, ArrowLeft } from 'lucide-react';

/**
 * Three-option confirmation dialog shown when cancelling Add/Edit forms that have unsaved data.
 * Clicking outside the backdrop does NOT dismiss this popup.
 */
export default function DraftConfirmDialog({
  isOpen,
  entityLabel = 'record',
  saveDraftLabel = 'Save Draft',
  isSaving = false,
  onSaveDraft,
  onDiscard,
  onContinue
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (!isSaving) onContinue();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, isSaving, onContinue]);

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 1150 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="draft-confirm-title"
    >
      <div
        className="modal-dialog modal-dialog-sm"
        onClick={(e) => e.stopPropagation()}
        style={{ padding: 0 }}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--warning-bg)',
                border: '1px solid var(--warning-border)',
                color: 'var(--warning)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <AlertTriangle size={17} />
            </div>
            <h2
              id="draft-confirm-title"
              style={{ fontSize: '1.0625rem', fontWeight: 700, color: 'var(--dark-navy)', margin: 0 }}
            >
              Save Unsaved Changes?
            </h2>
          </div>
        </div>

        <div className="modal-body" style={{ padding: '1.25rem 1.5rem' }}>
          <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            You have entered details for this {entityLabel}. Would you like to save your progress as a draft, discard your changes, or continue editing?
          </p>
        </div>

        <div
          className="modal-footer"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            gap: '0.625rem',
            padding: '0.875rem 1.25rem'
          }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onContinue}
            disabled={isSaving}
          >
            <ArrowLeft size={15} />
            Continue Editing
          </button>

          <button
            type="button"
            className="btn btn-cancel"
            onClick={onDiscard}
            disabled={isSaving}
          >
            <Trash2 size={15} />
            Discard Changes
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={onSaveDraft}
            disabled={isSaving}
          >
            <Save size={15} />
            {isSaving ? 'Saving Draft...' : saveDraftLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
