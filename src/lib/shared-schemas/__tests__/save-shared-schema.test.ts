import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Diagram } from '@/lib/domain/diagram';
import type { DBTable } from '@/lib/domain/db-table';
import { DatabaseType } from '@/lib/domain/database-type';
import { toSharedFile } from '../merge-layout';
import {
    NoLayoutChangesError,
    saveNewSchema,
    saveSharedSchema,
    schemaFileFor,
    sharedSchemaFileOf,
} from '../save-shared-schema';
import { SYNC_STATE_KEY } from '../sync-shared-schemas';

const FILE = 'eventmanagement.chartdb.json';
const CREATED = new Date('2026-01-02T03:04:05.000Z');

const table = (name: string, overrides: Partial<DBTable> = {}): DBTable => ({
    id: `id-${name}`,
    name,
    schema: 'public',
    x: 0,
    y: 0,
    fields: [
        {
            id: `${name}-id`,
            name: 'id',
            type: { id: 'integer', name: 'integer' },
            primaryKey: true,
            unique: true,
            nullable: false,
            createdAt: 0,
        },
    ],
    indexes: [],
    color: '#default',
    isView: false,
    createdAt: 0,
    ...overrides,
});

const served: Diagram = {
    id: 'served',
    name: 'EventManagement',
    databaseType: DatabaseType.POSTGRESQL,
    tables: [table('user'), table('event')],
    relationships: [],
    createdAt: CREATED,
    updatedAt: CREATED,
};
const SERVED_TEXT = toSharedFile(served);

// The browser copy: other table order and ids, one table moved into a new
// area, and a field added by hand (structure never goes back).
const edited: Diagram = {
    ...served,
    id: 'local',
    areas: [
        {
            id: 'area-1',
            name: 'Core',
            x: 0,
            y: 0,
            width: 100,
            height: 100,
            color: '#b067e9',
        },
    ],
    tables: [
        table('event', { id: 'local-event' }),
        table('user', {
            id: 'local-user',
            x: 10,
            y: 20,
            parentAreaId: 'area-1',
            fields: [
                ...table('user').fields,
                {
                    id: 'x',
                    name: 'local_only',
                    type: { id: 'text', name: 'text' },
                    primaryKey: false,
                    unique: false,
                    nullable: true,
                    createdAt: 0,
                },
            ],
        }),
    ],
};

const respond = (put: Response) =>
    vi
        .fn()
        .mockResolvedValueOnce(new Response(SERVED_TEXT))
        .mockResolvedValueOnce(put);

beforeEach(() => {
    localStorage.setItem(
        SYNC_STATE_KEY,
        JSON.stringify({ [FILE]: { mtime: 'x', diagramId: 'em' } })
    );
});

afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
});

describe('sharedSchemaFileOf', () => {
    it('names the file a synced diagram comes from', () => {
        expect(sharedSchemaFileOf('em')).toBe(FILE);
    });

    it('is undefined for a diagram made in this browser', () => {
        expect(sharedSchemaFileOf('mine')).toBeUndefined();
    });
});

describe('saveSharedSchema', () => {
    it('sends the served structure with the browser layout and returns the PR url', async () => {
        const fetchMock = respond(
            new Response(JSON.stringify({ pull_request: 'https://pr/1' }))
        );
        vi.stubGlobal('fetch', fetchMock);

        expect(await saveSharedSchema(FILE, edited)).toBe('https://pr/1');

        const [url, init] = fetchMock.mock.calls[1];
        expect(url).toBe(`/api/schemas/${FILE}`);
        expect(init.method).toBe('PUT');
        const sent = JSON.parse(init.body);
        expect(sent.tables.map((t: DBTable) => t.name)).toEqual([
            'user',
            'event',
        ]);
        const [user] = sent.tables;
        expect([user.x, user.y]).toEqual([10, 20]);
        expect(user.fields.map((f: { name: string }) => f.name)).toEqual([
            'id',
        ]);
        expect(user.parentAreaId).toBe(sent.areas[0].id);
        expect(sent.createdAt).toBe(CREATED.toISOString());
    });

    it('sends nothing when the layout did not change', async () => {
        const fetchMock = respond(new Response('{}'));
        vi.stubGlobal('fetch', fetchMock);

        await expect(saveSharedSchema(FILE, served)).rejects.toBeInstanceOf(
            NoLayoutChangesError
        );
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('fails with the server message', async () => {
        vi.stubGlobal(
            'fetch',
            respond(
                new Response(JSON.stringify({ error: 'unknown schema' }), {
                    status: 404,
                })
            )
        );

        await expect(saveSharedSchema(FILE, edited)).rejects.toThrow(
            'unknown schema'
        );
    });
});

describe('schemaFileFor', () => {
    it('turns a project name into a schemas/ file name', () => {
        expect(schemaFileFor(' Warehouse DB! ')).toBe(
            'warehouse-db.chartdb.json'
        );
    });

    it('is undefined when nothing usable is left', () => {
        expect(schemaFileFor(' ?! ')).toBeUndefined();
    });
});

describe('saveNewSchema', () => {
    it('adds the whole diagram as a new shared file', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                new Response(JSON.stringify({ pull_request: 'https://pr/2' }))
            );
        vi.stubGlobal('fetch', fetchMock);

        expect(await saveNewSchema('warehouse.chartdb.json', edited)).toBe(
            'https://pr/2'
        );

        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe('/api/schemas/warehouse.chartdb.json?new=1');
        expect(init.method).toBe('PUT');
        const sent = JSON.parse(init.body);
        expect(sent.tables).toHaveLength(2);
        expect(sent.areas.map((a: { name: string }) => a.name)).toEqual([
            'Core',
        ]);
    });
});
