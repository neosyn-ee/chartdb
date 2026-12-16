// Regenerates a shared ChartDB diagram from a `pg_dump --schema-only` file,
// keeping the hand-made layout of the previous diagram. Run by the
// neosyn-demo-hub "schemas-sync" workflow:
//
//   SQL_IN=schema.sql DIAGRAM=schemas/eventmanagement.chartdb.json \
//   npx -y vite-node@3.2.4 scripts/schema-to-diagram.ts
//
// vite-node resolves the `@/` alias through vite.config.ts, like the app build.
// The file is rewritten only when the structure changed, so a migration that
// does not touch the schema opens no PR.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { sqlImportToDiagram } from '@/lib/data/sql-import';
import { DatabaseType } from '@/lib/domain/database-type';
import {
    diagramFromJSONInput,
    diagramToJSONOutput,
} from '@/lib/export-import-utils';
import { hasSameContent, mergeLayout } from '@/lib/shared-schemas/merge-layout';

// Node has no localStorage; ChartDB reads a workspace id from it when it
// generates ids (at call time, not at import time).
const memory = new Map<string, string>();
Object.assign(globalThis, {
    localStorage: {
        getItem: (key: string) => memory.get(key) ?? null,
        setItem: (key: string, value: string) => void memory.set(key, value),
        removeItem: (key: string) => void memory.delete(key),
    },
});

const requireEnv = (name: string): string => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is required`);
    return value;
};

const main = async () => {
    const sqlPath = requireEnv('SQL_IN');
    const diagramPath = requireEnv('DIAGRAM');

    const previous = existsSync(diagramPath)
        ? diagramFromJSONInput(readFileSync(diagramPath, 'utf8'))
        : undefined;
    const generated = await sqlImportToDiagram({
        sqlContent: readFileSync(sqlPath, 'utf8'),
        sourceDatabaseType: DatabaseType.POSTGRESQL,
        targetDatabaseType: DatabaseType.POSTGRESQL,
    });
    const merged = mergeLayout(generated, previous);

    if (previous && hasSameContent(previous, merged)) {
        process.stdout.write('unchanged\n');
        return;
    }

    writeFileSync(diagramPath, `${diagramToJSONOutput(merged)}\n`);
    process.stdout.write(
        `updated: ${merged.tables?.length ?? 0} tables, ${merged.relationships?.length ?? 0} relationships\n`
    );
};

main().catch((error: unknown) => {
    process.stderr.write(
        `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`
    );
    process.exit(1);
});
