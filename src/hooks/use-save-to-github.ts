import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useChartDB } from '@/hooks/use-chartdb';
import { useAlert } from '@/context/alert-context/alert-context';
import {
    NoLayoutChangesError,
    saveNewSchema,
    saveSharedSchema,
    schemaFileFor,
    sharedSchemaFileOf,
} from '@/lib/shared-schemas/save-shared-schema';

// A diagram mirrored from schemas/ sends back its layout; one made in this
// browser is added as a new file, under a project name asked once.
export const useSaveToGitHub = () => {
    const { currentDiagram } = useChartDB();
    const { showAlert } = useAlert();
    const { t } = useTranslation();
    const sharedFile = sharedSchemaFileOf(currentDiagram.id);

    const saveToGitHub = useCallback(async () => {
        const file =
            sharedFile ??
            schemaFileFor(
                window.prompt(
                    t('save_to_github_alert.name_prompt'),
                    currentDiagram.name
                ) ?? ''
            );
        if (!file) return;
        try {
            const url = sharedFile
                ? await saveSharedSchema(file, currentDiagram)
                : await saveNewSchema(file, currentDiagram);
            showAlert({
                title: t('save_to_github_alert.done_title'),
                description: t('save_to_github_alert.done_description'),
                actionLabel: t('save_to_github_alert.open'),
                closeLabel: t('save_to_github_alert.close'),
                onAction: () => window.open(url, '_blank', 'noopener'),
            });
        } catch (error) {
            if (error instanceof NoLayoutChangesError) {
                showAlert({
                    title: t('save_to_github_alert.no_changes'),
                    closeLabel: t('save_to_github_alert.close'),
                });
                return;
            }
            showAlert({
                title: t('save_to_github_alert.failed_title'),
                description:
                    error instanceof Error ? error.message : String(error),
                closeLabel: t('save_to_github_alert.close'),
            });
        }
    }, [sharedFile, currentDiagram, showAlert, t]);

    return { saveToGitHub };
};
