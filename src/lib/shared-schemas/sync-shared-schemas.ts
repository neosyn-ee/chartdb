import type { Diagram } from '@/lib/domain/diagram';
import { diagramFromJSONInput } from '@/lib/export-import-utils';

// Shared diagrams are served next to the app under `schemas/` (nginx
// autoindex JSON) and mirrored into this browser's IndexedDB, so nobody has
// to import them by hand. The served copy wins: local edits to a shared
// diagram are replaced when its file changes.

export const SHARED_SCHEMA_SUFFIX = '.chartdb.json';
export const SYNC_STATE_KEY = 'chartdb-shared-schemas';
export const SCHEMAS_URL = `${import.meta.env.BASE_URL}schemas/`;

export interface SharedSchemaFile {
    name: string;
    mtime: string;
}

interface SyncedSchema {
    mtime: string;
    diagramId: string;
}

export type SyncState = Record<string, SyncedSchema>;

export const readSyncState = (): SyncState =>
    JSON.parse(localStorage.getItem(SYNC_STATE_KEY) ?? '{}');

interface DiagramStorage {
    addDiagram: (params: { diagram: Diagram }) => Promise<void>;
    deleteDiagram: (id: string) => Promise<void>;
}

interface SharedSchemasDeps extends DiagramStorage {
    state: SyncState;
    listFiles: () => Promise<SharedSchemaFile[]>;
    readFile: (name: string) => Promise<string>;
}

const parseDiagram = async (
    readFile: SharedSchemasDeps['readFile'],
    name: string
): Promise<Diagram | undefined> => {
    try {
        return diagramFromJSONInput(await readFile(name));
    } catch {
        return undefined;
    }
};

// Throws when the file list cannot be read: treating that as "no files"
// would delete every shared diagram on a transient error.
export const syncSharedSchemas = async ({
    state,
    listFiles,
    readFile,
    addDiagram,
    deleteDiagram,
}: SharedSchemasDeps): Promise<SyncState> => {
    const files = (await listFiles()).filter((file) =>
        file.name.endsWith(SHARED_SCHEMA_SUFFIX)
    );
    const next: SyncState = {};

    for (const file of files) {
        const synced = state[file.name];
        if (synced?.mtime === file.mtime) {
            next[file.name] = synced;
            continue;
        }

        const diagram = await parseDiagram(readFile, file.name);
        if (!diagram) {
            if (synced) next[file.name] = synced;
            continue;
        }

        // Reusing the id keeps /diagrams/<id> links valid across updates.
        const diagramId = synced?.diagramId ?? diagram.id;
        if (synced) await deleteDiagram(synced.diagramId);
        await addDiagram({ diagram: { ...diagram, id: diagramId } });
        next[file.name] = { mtime: file.mtime, diagramId };
    }

    for (const [name, synced] of Object.entries(state)) {
        if (!(name in next)) await deleteDiagram(synced.diagramId);
    }

    return next;
};

export const fetchText = async (url: string): Promise<string> => {
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    return response.text();
};

let syncing: Promise<void> | undefined;

// Once per page load: StrictMode and route changes re-run the loader effect.
export const syncSharedSchemasOnce = (storage: DiagramStorage): Promise<void> =>
    (syncing ??= (async () => {
        try {
            const next = await syncSharedSchemas({
                ...storage,
                state: readSyncState(),
                listFiles: async () => JSON.parse(await fetchText(SCHEMAS_URL)),
                readFile: (name) =>
                    fetchText(`${SCHEMAS_URL}${encodeURIComponent(name)}`),
            });
            localStorage.setItem(SYNC_STATE_KEY, JSON.stringify(next));
        } catch {
            // Shared schemas are optional: the editor works without them.
        }
    })());
