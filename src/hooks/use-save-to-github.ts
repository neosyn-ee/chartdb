import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useChartDB } from '@/hooks/use-chartdb';
import { useAlert } from '@/context/alert-context/alert-context';
import {
    NoLayoutChangesError,
    saveSharedSchema,
    sharedSchemaFileOf,
} from '@/lib/shared-schemas/save-shared-schema';

// Only diagrams mirrored from the shared schemas/ folder can go back.
export const useSaveToGitHub = () => {
    const { currentDiagram } = useChartDB();
    const { showAlert } = useAlert();
    const { t } = useTranslation();
    const sharedFile = sharedSchemaFileOf(currentDiagram.id);

    const saveToGitHub = useCallback(async () => {
        if (!sharedFile) return;
        try {
            const url = await saveSharedSchema(sharedFile, currentDiagram);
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

    return { canSaveToGitHub: !!sharedFile, saveToGitHub };
};
