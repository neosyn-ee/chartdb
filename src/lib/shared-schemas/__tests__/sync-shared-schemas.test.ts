import { describe, it, expect } from 'vitest';
import type { Diagram } from '@/lib/domain/diagram';
import {
    syncSharedSchemas,
    type SharedSchemaFile,
    type SyncState,
} from '../sync-shared-schemas';

const diagramJson = (name: string) =>
    JSON.stringify({
        id: 'exported-id',
        name,
        databaseType: 'postgresql',
        tables: [],
        relationships: [],
    });

const createHarness = (
    files: SharedSchemaFile[],
    contents: Record<string, string>
) => {
    const stored = new Map<string, Diagram>();
    return {
        stored,
        deps: (state: SyncState) => ({
            state,
            listFiles: async () => files,
            readFile: async (name: string) => contents[name],
            addDiagram: async ({ diagram }: { diagram: Diagram }) => {
                if (stored.has(diagram.id)) {
                    throw new Error(`duplicate diagram ${diagram.id}`);
                }
                stored.set(diagram.id, diagram);
            },
            deleteDiagram: async (id: string) => {
                stored.delete(id);
            },
        }),
    };
};

describe('syncSharedSchemas', () => {
    it('adds every shared diagram and ignores other files', async () => {
        const { stored, deps } = createHarness(
            [
                { name: 'taxai.chartdb.json', mtime: 'm1' },
                { name: 'taxai.sql', mtime: 'm1' },
            ],
            { 'taxai.chartdb.json': diagramJson('TAXAI') }
        );

        const state = await syncSharedSchemas(deps({}));

        expect([...stored.values()].map((d) => d.name)).toEqual(['TAXAI']);
        expect(Object.keys(state)).toEqual(['taxai.chartdb.json']);
        expect(stored.has(state['taxai.chartdb.json'].diagramId)).toBe(true);
    });

    it('leaves an unchanged diagram alone', async () => {
        const { stored, deps } = createHarness(
            [{ name: 'taxai.chartdb.json', mtime: 'm1' }],
            {}
        );
        const state = {
            'taxai.chartdb.json': { mtime: 'm1', diagramId: 'd1' },
        };

        const next = await syncSharedSchemas(deps(state));

        expect(stored.size).toBe(0);
        expect(next).toEqual(state);
    });

    it('replaces a changed diagram and keeps its id, so links stay valid', async () => {
        const { stored, deps } = createHarness(
            [{ name: 'taxai.chartdb.json', mtime: 'm2' }],
            { 'taxai.chartdb.json': diagramJson('TAXAI v2') }
        );
        stored.set('d1', { name: 'TAXAI v1' } as Diagram);

        const next = await syncSharedSchemas(
            deps({ 'taxai.chartdb.json': { mtime: 'm1', diagramId: 'd1' } })
        );

        expect(stored.get('d1')?.name).toBe('TAXAI v2');
        expect(stored.size).toBe(1);
        expect(next['taxai.chartdb.json']).toEqual({
            mtime: 'm2',
            diagramId: 'd1',
        });
    });

    it('removes a diagram whose file is no longer shared', async () => {
        const { stored, deps } = createHarness([], {});
        stored.set('d1', { name: 'Diario' } as Diagram);

        const next = await syncSharedSchemas(
            deps({ 'diario.chartdb.json': { mtime: 'm1', diagramId: 'd1' } })
        );

        expect(stored.size).toBe(0);
        expect(next).toEqual({});
    });

    it('keeps the last good copy when a changed file is broken', async () => {
        const { stored, deps } = createHarness(
            [
                { name: 'taxai.chartdb.json', mtime: 'm2' },
                { name: 'conf.chartdb.json', mtime: 'm1' },
            ],
            {
                'taxai.chartdb.json': '{ not json',
                'conf.chartdb.json': diagramJson('Confitech'),
            }
        );
        stored.set('d1', { name: 'TAXAI v1' } as Diagram);
        const synced = { mtime: 'm1', diagramId: 'd1' };

        const next = await syncSharedSchemas(
            deps({ 'taxai.chartdb.json': synced })
        );

        expect(stored.get('d1')?.name).toBe('TAXAI v1');
        expect(next['taxai.chartdb.json']).toEqual(synced);
        expect(next['conf.chartdb.json']).toBeDefined();
    });

    it('changes nothing when the file list cannot be read', async () => {
        const { stored, deps } = createHarness([], {});
        stored.set('d1', { name: 'TAXAI' } as Diagram);

        await expect(
            syncSharedSchemas({
                ...deps({
                    'taxai.chartdb.json': { mtime: 'm1', diagramId: 'd1' },
                }),
                listFiles: async () => {
                    throw new Error('HTTP 404');
                },
            })
        ).rejects.toThrow('HTTP 404');
        expect(stored.has('d1')).toBe(true);
    });
});
