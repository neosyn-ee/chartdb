import { describe, it, expect } from 'vitest';
import type { Diagram } from '@/lib/domain/diagram';
import type { DBTable } from '@/lib/domain/db-table';
import type { DataType } from '@/lib/data/data-types/data-types';
import { DatabaseType } from '@/lib/domain/database-type';
import { hasSameContent, mergeLayout, toSharedFile } from '../merge-layout';

const table = (name: string, overrides: Partial<DBTable> = {}): DBTable => ({
    id: `id-${name}`,
    name,
    schema: 'public',
    x: 0,
    y: 0,
    fields: [],
    indexes: [],
    color: '#default',
    isView: false,
    createdAt: 0,
    ...overrides,
});

const diagram = (overrides: Partial<Diagram> = {}): Diagram => ({
    id: 'd',
    name: 'Generated',
    databaseType: DatabaseType.POSTGRESQL,
    tables: [],
    relationships: [],
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...overrides,
});

describe('mergeLayout', () => {
    it('returns the generated diagram when there is no previous one', () => {
        const generated = diagram({ tables: [table('user')] });

        expect(mergeLayout(generated)).toBe(generated);
    });

    it('keeps placement, colour and area of tables that already existed', () => {
        const previous = diagram({
            name: 'EventManagement (Kunst)',
            tables: [
                table('user', {
                    x: 120,
                    y: 340,
                    color: '#ff0000',
                    width: 300,
                    expanded: true,
                    parentAreaId: 'area-1',
                }),
            ],
            areas: [
                {
                    id: 'area-1',
                    name: 'Users',
                    x: 0,
                    y: 0,
                    width: 500,
                    height: 500,
                    color: '#00ff00',
                },
            ],
        });
        const generated = diagram({
            tables: [
                table('user', {
                    fields: [{ id: 'f', name: 'email' } as never],
                }),
            ],
        });

        const merged = mergeLayout(generated, previous);

        expect(merged.name).toBe('EventManagement (Kunst)');
        expect(merged.areas).toEqual(previous.areas);
        expect(merged.tables?.[0]).toMatchObject({
            x: 120,
            y: 340,
            color: '#ff0000',
            width: 300,
            expanded: true,
            parentAreaId: 'area-1',
        });
        expect(merged.tables?.[0].fields).toEqual(generated.tables?.[0].fields);
    });

    it('matches tables by schema too, and leaves new ones where generated', () => {
        const previous = diagram({
            tables: [table('user', { schema: 'auth', x: 999 })],
        });
        const generated = diagram({
            tables: [table('user', { schema: 'public', x: 10 })],
        });

        expect(mergeLayout(generated, previous).tables?.[0].x).toBe(10);
    });

    it('keeps the areas in the order of the generated file', () => {
        // The browser lists areas by their random ids, not as the file has them.
        const area = (id: string, name: string) => ({
            id,
            name,
            x: 0,
            y: 0,
            width: 100,
            height: 100,
            color: '#fff',
        });
        const served = diagram({
            areas: [area('1', 'Tenancy'), area('2', 'Eventi')],
            tables: [
                table('tenant', { parentAreaId: '1' }),
                table('event', { parentAreaId: '2' }),
            ],
        });
        const browser = diagram({
            areas: [area('zz', 'Eventi'), area('aa', 'Tenancy')],
            tables: [
                table('tenant', { parentAreaId: 'aa' }),
                table('event', { parentAreaId: 'zz' }),
            ],
        });

        const merged = mergeLayout(served, browser);

        expect(merged.areas?.map((a) => a.name)).toEqual(['Tenancy', 'Eventi']);
        expect(hasSameContent(served, merged)).toBe(true);
    });

    it('drops tables that no longer exist', () => {
        const previous = diagram({ tables: [table('user'), table('legacy')] });
        const generated = diagram({ tables: [table('user')] });

        expect(
            mergeLayout(generated, previous).tables?.map((t) => t.name)
        ).toEqual(['user']);
    });
});

describe('hasSameContent', () => {
    it('ignores ids and timestamps', () => {
        const a = diagram({ tables: [table('user', { id: 'a' })] });
        const b = diagram({
            id: 'other',
            tables: [table('user', { id: 'b' })],
            createdAt: new Date(1),
            updatedAt: new Date(2),
        });

        expect(hasSameContent(a, b)).toBe(true);
    });

    it('ignores key order', () => {
        // The SQL parser and the JSON loader build objects in different orders.
        const { name, ...rest } = table('user');
        const a = diagram({ tables: [table('user')] });
        const b = diagram({ tables: [{ ...rest, name }] });

        expect(hasSameContent(a, b)).toBe(true);
    });

    it('ignores keys the diagram schema drops on load', () => {
        // The SQL parser adds type.usageLevel; a saved diagram no longer has it.
        const field = (type: DataType) => ({
            id: 'f',
            name: 'platform',
            type,
            primaryKey: true,
            unique: false,
            nullable: false,
            createdAt: 0,
        });
        const a = diagram({
            tables: [
                table('user', {
                    fields: [field({ id: 'text', name: 'text' })],
                }),
            ],
        });
        const b = diagram({
            tables: [
                table('user', {
                    fields: [
                        field({
                            id: 'text',
                            name: 'text',
                            usageLevel: 1,
                        } as DataType),
                    ],
                }),
            ],
        });

        expect(hasSameContent(a, b)).toBe(true);
    });

    it('detects a structural change', () => {
        const a = diagram({ tables: [table('user')] });
        const b = diagram({ tables: [table('user'), table('event')] });

        expect(hasSameContent(a, b)).toBe(false);
    });
});

describe('toSharedFile', () => {
    it('writes what the browser loader keeps, with the diagram dates', () => {
        const created = new Date('2026-01-02T03:04:05.000Z');
        const text = toSharedFile(
            diagram({
                createdAt: created,
                tables: [
                    table('user', {
                        fields: [
                            {
                                id: 'f',
                                name: 'id',
                                type: {
                                    id: 'text',
                                    name: 'text',
                                    usageLevel: 1,
                                } as DataType,
                                primaryKey: true,
                                unique: false,
                                nullable: false,
                                createdAt: 0,
                            },
                        ],
                    }),
                ],
            })
        );

        expect(text.endsWith('}\n')).toBe(true);
        expect(text).not.toContain('usageLevel');
        expect(JSON.parse(text).createdAt).toBe(created.toISOString());
    });
});
