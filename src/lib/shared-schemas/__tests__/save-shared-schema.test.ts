import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Diagram } from '@/lib/domain/diagram';
import { DatabaseType } from '@/lib/domain/database-type';
import { diagramToJSONOutput } from '@/lib/export-import-utils';
import { saveSharedSchema, sharedSchemaFileOf } from '../save-shared-schema';
import { SYNC_STATE_KEY } from '../sync-shared-schemas';

const diagram: Diagram = {
    id: 'local-id',
    name: 'EventManagement',
    databaseType: DatabaseType.POSTGRESQL,
    tables: [],
    relationships: [],
    createdAt: new Date(0),
    updatedAt: new Date(0),
};

beforeEach(() => {
    localStorage.setItem(
        SYNC_STATE_KEY,
        JSON.stringify({
            'eventmanagement.chartdb.json': { mtime: 'x', diagramId: 'em' },
        })
    );
});

afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
});

describe('sharedSchemaFileOf', () => {
    it('names the file a synced diagram comes from', () => {
        expect(sharedSchemaFileOf('em')).toBe('eventmanagement.chartdb.json');
    });

    it('is undefined for a diagram made in this browser', () => {
        expect(sharedSchemaFileOf('mine')).toBeUndefined();
    });
});

describe('saveSharedSchema', () => {
    it('sends the diagram as the workflow writes it and returns the PR url', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValue(
                new Response(JSON.stringify({ pull_request: 'https://pr/1' }))
            );
        vi.stubGlobal('fetch', fetchMock);

        const url = await saveSharedSchema(
            'eventmanagement.chartdb.json',
            diagram
        );

        expect(url).toBe('https://pr/1');
        expect(fetchMock).toHaveBeenCalledWith(
            '/api/schemas/eventmanagement.chartdb.json',
            {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: `${diagramToJSONOutput(diagram)}\n`,
            }
        );
    });

    it('fails with the server message', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(
                new Response(JSON.stringify({ error: 'unknown schema' }), {
                    status: 404,
                })
            )
        );

        await expect(
            saveSharedSchema('nope.chartdb.json', diagram)
        ).rejects.toThrow('unknown schema');
    });
});
