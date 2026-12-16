import type { Diagram } from '@/lib/domain/diagram';
import type { DBTable } from '@/lib/domain/db-table';
import {
    diagramFromJSONInput,
    diagramToJSONOutput,
} from '@/lib/export-import-utils';

// A diagram regenerated from migrations keeps what people arranged by hand in
// the previous one; the structure (fields, indexes, relationships) comes from
// the migrations.
const LAYOUT_KEYS = [
    'x',
    'y',
    'color',
    'width',
    'expanded',
    'parentAreaId',
] as const satisfies readonly (keyof DBTable)[];

// Timestamps change on every generation; ids are renumbered on export.
const VOLATILE_KEYS = new Set(['id', 'createdAt', 'updatedAt']);

const tableKey = (table: Pick<DBTable, 'schema' | 'name'>) =>
    `${table.schema ?? ''}.${table.name}`;

const pickLayout = (table: DBTable): Partial<DBTable> =>
    Object.fromEntries(LAYOUT_KEYS.map((key) => [key, table[key]]));

// The browser lists areas and notes by their random ids: keep the order of the
// generated file so a save does not reshuffle them. New ones go last.
const inOrderOf = <T>(
    items: T[] | undefined,
    reference: T[] | undefined,
    key: (item: T) => string
): T[] | undefined => {
    if (!items) return items;
    const rank = new Map((reference ?? []).map((item, i) => [key(item), i]));
    const position = (item: T) => rank.get(key(item)) ?? rank.size;
    return [...items].sort((a, b) => position(a) - position(b));
};

export const mergeLayout = (
    generated: Diagram,
    previous?: Diagram
): Diagram => {
    if (!previous) return generated;

    const placed = new Map(
        (previous.tables ?? []).map((table) => [tableKey(table), table])
    );

    return {
        ...generated,
        name: previous.name,
        areas: inOrderOf(previous.areas, generated.areas, (a) => a.name),
        notes: inOrderOf(previous.notes, generated.notes, (n) => n.content),
        tables: (generated.tables ?? []).map((table) => {
            const old = placed.get(tableKey(table));
            return old ? { ...table, ...pickLayout(old) } : table;
        }),
    };
};

const stripVolatile = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(stripVolatile);
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(
        Object.entries(value)
            .filter(([key]) => !VOLATILE_KEYS.has(key))
            .map(([key, child]) => [key, stripVolatile(child)])
    );
};

// The one text form of a shared diagram, written by the schemas-sync CLI and
// by "Save to GitHub": what the browser loader keeps (it drops keys the schema
// does not know, which the SQL parser adds, and fixes the key order), so the
// two writers never differ by noise. The loader resets dates; these are kept.
export const toSharedFile = (diagram: Diagram): string => {
    const loaded = diagramFromJSONInput(diagramToJSONOutput(diagram));
    return `${diagramToJSONOutput({
        ...loaded,
        createdAt: diagram.createdAt,
        updatedAt: diagram.updatedAt,
    })}\n`;
};

const normalize = (diagram: Diagram): string =>
    JSON.stringify(stripVolatile(JSON.parse(toSharedFile(diagram))));

export const hasSameContent = (a: Diagram, b: Diagram): boolean =>
    normalize(a) === normalize(b);
