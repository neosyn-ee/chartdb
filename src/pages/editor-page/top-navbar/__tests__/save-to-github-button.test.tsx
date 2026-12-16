import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TooltipProvider } from '@/components/tooltip/tooltip';
import { SaveToGitHubButton } from '../save-to-github-button';

const renderButton = () =>
    render(
        <TooltipProvider>
            <SaveToGitHubButton />
        </TooltipProvider>
    );

const showAlert = vi.fn();
const saveSharedSchema = vi.fn();
let sharedFile: string | undefined;

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('@/hooks/use-chartdb', () => ({
    useChartDB: () => ({ currentDiagram: { id: 'diagram-1' } }),
}));
vi.mock('@/context/alert-context/alert-context', () => ({
    useAlert: () => ({ showAlert }),
}));
vi.mock('@/lib/shared-schemas/save-shared-schema', () => ({
    NoLayoutChangesError: class extends Error {},
    sharedSchemaFileOf: () => sharedFile,
    saveSharedSchema: (...args: unknown[]) => saveSharedSchema(...args),
}));

describe('SaveToGitHubButton', () => {
    beforeEach(() => {
        showAlert.mockReset();
        saveSharedSchema.mockReset();
    });

    it('is not shown on a diagram that is not shared', () => {
        sharedFile = undefined;
        renderButton();
        expect(screen.queryByRole('button')).toBeNull();
    });

    it('saves a shared diagram and links the pull request', async () => {
        sharedFile = 'eventmanagement.chartdb.json';
        saveSharedSchema.mockResolvedValue('https://github.com/pr/1');
        renderButton();

        fireEvent.click(
            screen.getByRole('button', { name: 'menu.actions.save_to_github' })
        );

        await waitFor(() => expect(showAlert).toHaveBeenCalledOnce());
        expect(saveSharedSchema).toHaveBeenCalledWith(
            'eventmanagement.chartdb.json',
            { id: 'diagram-1' }
        );
        expect(showAlert.mock.calls[0][0].title).toBe(
            'save_to_github_alert.done_title'
        );
    });
});
