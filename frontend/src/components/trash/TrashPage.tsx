/**
 * CESTINO DELLE CONVERSAZIONI
 * ---------------------------
 * Le conversazioni eliminate dalla chat finiscono qui: possono essere ripristinate
 * con un clic oppure eliminate definitivamente. Gli schemi creati restano sempre
 * al sicuro nelle Materie.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useChat } from '../../hooks/useChat';
import { navigate } from '../../hooks/useHashRoute';
import { conversationRepository } from '../../repositories/conversation-repository';
import { IconRestore, IconTrash } from '../common/Icons';
import { Button, Card, Toast } from '../common/ui';

export function TrashPage() {
  const deleted = useLiveQuery(() => conversationRepository.listDeleted(), []) ?? [];
  const { restore, deletePermanently, emptyTrash } = useChat();
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Cestino</h1>
          <p className="text-ink-soft">Le conversazioni eliminate restano qui finché non le svuoti. Gli schemi creati non vengono mai cancellati.</p>
        </div>
        {deleted.length > 0 && (
          <Button
            variant="danger"
            onClick={async () => {
              if (!window.confirm(`Eliminare definitivamente tutte le ${deleted.length} conversazioni nel cestino?`)) return;
              await emptyTrash();
              notify('Cestino svuotato.');
            }}
          >
            <IconTrash size={16} /> Svuota cestino
          </Button>
        )}
      </header>

      {deleted.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 py-12 text-center">
          <IconTrash size={32} className="text-ink-soft" />
          <p className="text-lg font-semibold">Il cestino è vuoto</p>
          <p className="text-ink-soft">Quando elimini una conversazione della chat la ritrovi qui per poterla recuperare.</p>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {deleted.map((c) => {
            const when = c.deletedAt
              ? new Date(c.deletedAt).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
              : '';
            return (
              <Card key={c.id} className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-lg font-semibold">{c.title}</h2>
                  <p className="text-sm text-ink-soft">
                    {c.messages.length} {c.messages.length === 1 ? 'messaggio' : 'messaggi'}
                    {when ? ` · spostata il ${when}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="primary"
                    onClick={async () => {
                      await restore(c.id);
                      notify(`Conversazione «${c.title}» ripristinata.`);
                      navigate({ page: 'chat', conversationId: c.id });
                    }}
                  >
                    <IconRestore size={16} /> Ripristina
                  </Button>
                  <Button
                    variant="danger"
                    onClick={async () => {
                      if (!window.confirm(`Eliminare definitivamente «${c.title}»?`)) return;
                      await deletePermanently(c.id);
                      notify('Conversazione eliminata definitivamente.');
                    }}
                  >
                    Elimina
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Toast message={toast} />
    </div>
  );
}
