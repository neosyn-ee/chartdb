import type { Diagram } from '@/lib/domain/diagram';
import { diagramToJSONOutput } from '@/lib/export-import-utils';
import { readSyncState } from './sync-shared-schemas';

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

// Returns the URL of the pull request.
export const saveSharedSchema = async (
    file: string,
    diagram: Diagram
): Promise<string> => {
    const response = await fetch(`${SAVE_URL}${encodeURIComponent(file)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        // Same text the schemas-sync workflow writes, so the PR diff shows
        // only what was edited.
        body: `${diagramToJSONOutput(diagram)}\n`,
    });
    if (!response.ok) throw new Error(await errorOf(response));
    return (await response.json()).pull_request;
};
