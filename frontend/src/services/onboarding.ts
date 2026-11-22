/**
 * PRESENTAZIONE INIZIALE: a chi mostrarla
 * ---------------------------------------
 * La presentazione (benvenuto → lettura → tipo di schema → esempi) serve a chi apre l'app
 * per la prima volta. Chi la usava già prima che esistesse non deve ritrovarsela davanti:
 * se sul dispositivo ci sono schemi o uno stile già allenato, la consideriamo fatta.
 */
import type { StyleProfile } from '../domain/style-dna';

export function isExistingUser(schemaCount: number, profile: StyleProfile): boolean {
  return (
    schemaCount > 0 ||
    profile.examples.length > 0 ||
    (profile.uploadedExamples?.length ?? 0) > 0 ||
    profile.styleNotes.length > 0 ||
    profile.corrections.length > 0
  );
}
