/**
 * CASELLA PER CARICARE UN FILE
 * Si sceglie il file con un clic o lo si trascina dentro. Usata dalla presentazione iniziale
 * e dalla pagina "Appunti e schemi caricati".
 */
import { useState, type DragEvent } from 'react';

export interface ShownFile {
  name: string;
  size: number;
  type?: string;
}

export const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toLocaleString('it-IT', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
const fileKind = (f: ShownFile) => (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf') ? 'PDF' : 'Immagine');

function matchesAccept(file: File, accept: string): boolean {
  const allowed = accept
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.length === 0) return true;
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  // Blocca sempre SVG e HTML anche se qualcuno usasse image/*
  if (type === 'image/svg+xml' || type === 'text/html' || name.endsWith('.svg') || name.endsWith('.html') || name.endsWith('.htm')) return false;
  return allowed.some((rule) => {
    if (rule.startsWith('.')) return name.endsWith(rule);
    if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
    return type === rule || (rule === 'application/pdf' && name.endsWith('.pdf'));
  });
}

/** Casella per scegliere un file con il clic o trascinandolo dentro. */
export function DropZone({
  label,
  accept,
  multiple = false,
  files,
  disabled,
  onFiles,
}: {
  label: string;
  accept: string;
  multiple?: boolean;
  /** I file già scelti (File, o file salvati nel browser con nome, dimensione e tipo). */
  files: ShownFile[];
  disabled: boolean;
  onFiles: (files: File[]) => void;
}) {
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (disabled) return;
    const dropped = [...e.dataTransfer.files].filter((f) => matchesAccept(f, accept));
    if (dropped.length) onFiles(multiple ? dropped : dropped.slice(0, 1));
  };
  return (
    <div className="flex flex-col gap-1">
      <span className="text-ink-soft">{label}</span>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={`flex min-h-32 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-6 text-center ${
          files.length ? 'border-accent bg-accent-soft' : over ? 'border-accent bg-surface-2' : 'border-line bg-paper'
        } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
      >
        <input
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          className="sr-only"
          onChange={(e) => {
            const chosen = [...(e.target.files ?? [])];
            e.target.value = '';
            if (chosen.length) onFiles(chosen);
          }}
        />
        {files.length === 0 ? (
          <>
            <span className="font-semibold text-accent">↑ Carica un file</span>
            <span className="text-sm text-ink-soft">oppure trascinalo qui</span>
          </>
        ) : (
          files.map((f) => (
            <span key={f.name} className="flex flex-col">
              <span className="font-semibold">{f.name}</span>
              <span className="text-sm text-ink-soft">
                {fileKind(f)} · {formatSize(f.size)}
              </span>
            </span>
          ))
        )}
      </label>
    </div>
  );
}
