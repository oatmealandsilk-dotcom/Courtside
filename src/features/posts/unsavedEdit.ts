import type { ID, TaggedCourt } from '@/data/types';

/**
 * An edit of a post or a thread that didn't save (no connection, say), kept on this phone so Edit opens with it already
 * typed instead of the old words. By what was edited: only the last edit sent of it, and only until Edit has opened with it.
 */
export interface UnsavedEdit { title?: string; body: string; taggedUserIds?: ID[]; location?: string; court?: TaggedCourt | null }

const edits = new Map<ID, { edit: UnsavedEdit; failed: boolean }>();

export function sendingEdit(id: ID, edit: UnsavedEdit) { edits.set(id, { edit, failed: false }); }
export function keepUnsavedEdit(id: ID, edit: UnsavedEdit) { if (edits.get(id)?.edit === edit) edits.set(id, { edit, failed: true }); }
export function peekUnsavedEdit(id: ID): UnsavedEdit | undefined { const last = edits.get(id); return last?.failed ? last.edit : undefined; }
export function clearUnsavedEdit(id: ID) { if (edits.get(id)?.failed) edits.delete(id); }
