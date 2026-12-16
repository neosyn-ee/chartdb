import { describe, it, expect } from 'vitest';
import type { Diagram } from '@/lib/domain/diagram';
import { DatabaseType } from '@/lib/domain/database-type';
import {
    diagramFromJSONInput,
    diagramToJSONOutput,
} from '@/lib/export-import-utils';

const diagramWithArea = (): Diagram => ({
    id: 'd',
    name: 'With area',
    databaseType: DatabaseType.POSTGRESQL,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    relationships: [],
    areas: [
        {
            id: 'area-users',
            name: 'Users',
            x: 0,
            y: 0,
            width: 400,
            height: 400,
            color: '#00ff00',
        },
    ],
    tables: [
        {
            id: 'table-user',
            name: 'user',
            schema: 'public',
            x: 10,
            y: 10,
            fields: [],
            indexes: [],
            color: '#ff0000',
            isView: false,
            createdAt: 0,
            parentAreaId: 'area-users',
        },
    ],
});

describe('cloning a diagram with areas', () => {
    it('keeps each table inside its area through JSON export and import', () => {
        const imported = diagramFromJSONInput(
            diagramToJSONOutput(diagramWithArea())
        );

        const [area] = imported.areas ?? [];
        const [table] = imported.tables ?? [];
        expect(area.id).not.toBe('area-users');
        expect(table.parentAreaId).toBe(area.id);
    });
});
