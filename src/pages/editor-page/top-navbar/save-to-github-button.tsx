import React from 'react';
import { Github } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/button/button';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/tooltip/tooltip';
import { useSaveToGitHub } from '@/hooks/use-save-to-github';

export const SaveToGitHubButton: React.FC = () => {
    const { t } = useTranslation();
    const { canSaveToGitHub, saveToGitHub } = useSaveToGitHub();
    if (!canSaveToGitHub) return null;

    const label = t('menu.actions.save_to_github');
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    size="icon"
                    variant="ghost"
                    aria-label={label}
                    onClick={saveToGitHub}
                >
                    <Github className="size-4" />
                </Button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    );
};
