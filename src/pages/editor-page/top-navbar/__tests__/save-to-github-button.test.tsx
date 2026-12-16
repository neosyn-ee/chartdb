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
const saveNewSchema = vi.fn();
let sharedFile: string | undefined;

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('@/hooks/use-chartdb', () => ({
    useChartDB: () => ({
        currentDiagram: { id: 'diagram-1', name: 'Warehouse' },
    }),
}));
vi.mock('@/context/alert-context/alert-context', () => ({
    useAlert: () => ({ showAlert }),
}));
vi.mock('@/lib/shared-schemas/save-shared-schema', () => ({
    NoLayoutChangesError: class extends Error {},
    sharedSchemaFileOf: () => sharedFile,
    saveSharedSchema: (...args: unknown[]) => saveSharedSchema(...args),
    saveNewSchema: (...args: unknown[]) => saveNewSchema(...args),
    schemaFileFor: (name: string) =>
        name.trim() ? `${name.trim().toLowerCase()}.chartdb.json` : undefined,
}));

describe('SaveToGitHubButton', () => {
    beforeEach(() => {
        showAlert.mockReset();
        saveSharedSchema.mockReset();
        saveNewSchema.mockReset();
    });

    it('asks a project name for a new diagram and adds it', async () => {
        sharedFile = undefined;
        const prompt = vi.spyOn(window, 'prompt').mockReturnValue('Warehouse');
        saveNewSchema.mockResolvedValue('https://github.com/pr/2');
        renderButton();

        fireEvent.click(
            screen.getByRole('button', { name: 'menu.actions.save_to_github' })
        );

        await waitFor(() => expect(showAlert).toHaveBeenCalledOnce());
        expect(prompt).toHaveBeenCalledWith(
            'save_to_github_alert.name_prompt',
            'Warehouse'
        );
        expect(saveNewSchema).toHaveBeenCalledWith('warehouse.chartdb.json', {
            id: 'diagram-1',
            name: 'Warehouse',
        });
        expect(saveSharedSchema).not.toHaveBeenCalled();
    });

    it('saves nothing when the name prompt is cancelled', async () => {
        sharedFile = undefined;
        vi.spyOn(window, 'prompt').mockReturnValue(null);
        renderButton();

        fireEvent.click(
            screen.getByRole('button', { name: 'menu.actions.save_to_github' })
        );

        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(saveNewSchema).not.toHaveBeenCalled();
        expect(showAlert).not.toHaveBeenCalled();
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
            { id: 'diagram-1', name: 'Warehouse' }
        );
        expect(showAlert.mock.calls[0][0].title).toBe(
            'save_to_github_alert.done_title'
        );
    });
});
