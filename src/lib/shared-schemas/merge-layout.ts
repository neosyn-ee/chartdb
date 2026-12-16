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
        areas: previous.areas,
        notes: previous.notes,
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

// Through the same loader the browser uses: it drops keys the schema does not
// know (the SQL parser adds some) and fixes the key order.
const normalize = (diagram: Diagram): string => {
    const loaded = diagramFromJSONInput(diagramToJSONOutput(diagram));
    return JSON.stringify(
        stripVolatile(JSON.parse(diagramToJSONOutput(loaded)))
    );
};

export const hasSameContent = (a: Diagram, b: Diagram): boolean =>
    normalize(a) === normalize(b);
