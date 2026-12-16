import type { Diagram } from '@/lib/domain/diagram';
import { diagramFromJSONInput } from '@/lib/export-import-utils';
import { hasSameContent, mergeLayout, toSharedFile } from './merge-layout';
import { fetchText, readSyncState, SCHEMAS_URL } from './sync-shared-schemas';

// The reverse of the sync: a shared diagram edited in this browser goes back
// to the shared copy as a pull request, opened by a small service next to the
// app (neosyn-demo-hub chartdb-save). The app itself holds no GitHub token.
const SAVE_URL = `${import.meta.env.BASE_URL}api/schemas/`;

export const sharedSchemaFileOf = (diagramId: string): string | undefined =>
    Object.entries(readSyncState()).find(
        ([, synced]) => synced.diagramId === diagramId
    )?.[0];

const errorOf = async (response: Response): Promise<string> => {
    try {
        return (await response.json()).error ?? `HTTP ${response.status}`;
    } catch {
        return `HTTP ${response.status}`;
    }
};

export class NoLayoutChangesError extends Error {}

// Only the layout goes back: structure, table order and ids come from the
// served file (the migrations own the structure), so the PR diff shows just
// what was moved, coloured or grouped. Returns the URL of the pull request.
export const saveSharedSchema = async (
    file: string,
    diagram: Diagram
): Promise<string> => {
    const servedText = await fetchText(
        `${SCHEMAS_URL}${encodeURIComponent(file)}`
    );
    const served = diagramFromJSONInput(servedText);
    const updated = {
        ...mergeLayout(served, diagram),
        createdAt: new Date(JSON.parse(servedText).createdAt),
        updatedAt: new Date(),
    };
    if (hasSameContent(served, updated)) throw new NoLayoutChangesError();

    const response = await fetch(`${SAVE_URL}${encodeURIComponent(file)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: toSharedFile(updated),
    });
    if (!response.ok) throw new Error(await errorOf(response));
    return (await response.json()).pull_request;
};
