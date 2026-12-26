import { useState } from 'react';
import { Alert, Button, errorMessage, Field, Modal, Textarea } from '../../components/ui.tsx';

export interface NoteRequest {
  title: string;
  label: string;
  confirmLabel: string;
  danger?: boolean;
  minLength?: number;
  placeholder?: string;
  onSubmit: (note: string) => Promise<unknown>;
}

/** Modal that collects a note (reason, bank reference…) before running an admin action. */
export function NoteDialog({ request, onClose }: { request: NoteRequest | null; onClose: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!request) return null;
  const min = request.minLength ?? 0;
  const close = () => {
    setNote('');
    setError(null);
    onClose();
  };
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await request.onSubmit(note.trim());
      close();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={close} title={request.title}>
      <div className="space-y-4">
        <Field label={request.label} hint={min ? `At least ${min} characters.` : 'Optional.'}>
          {(id) => <Textarea id={id} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={request.placeholder} autoFocus />}
        </Field>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>Cancel</Button>
          <Button variant={request.danger ? 'danger' : 'primary'} onClick={submit} loading={busy} disabled={note.trim().length < min}>
            {request.confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** Wraps an admin action with a shared busy flag and error/notice reporting. */
export function useAdminAction(onDone?: () => unknown) {
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const run = async (id: string, fn: () => Promise<unknown>, done: string) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(done);
      await onDone?.();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };
  const feedback = (
    <>
      {notice && <Alert tone="success" className="mb-3">{notice}</Alert>}
      {error && <Alert tone="error" className="mb-3">{error}</Alert>}
    </>
  );
  return { run, busyId, feedback, setNotice, setError };
}
