import { describe, it, expect, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { TranslateButton, TranslateStatus, useTranslator, type TranslateRun } from '@/components/admin/TranslateButton';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import type { Locale } from '@/i18n/config';

const text = getDictionary('no').admin.articlesForm;
const LABEL = 'Oversett fra norsk';

function Form({ run, willOverwrite, disabled }: { run: TranslateRun; willOverwrite: () => boolean; disabled?: boolean }) {
    const translator = useTranslator();
    const [tab, setTab] = useState<Locale>('en');
    return (
        <div>
            <button type="button" onClick={() => setTab(tab === 'en' ? 'no' : 'en')}>tab</button>
            <TranslateButton
                translator={translator}
                label={LABEL}
                target={tab}
                hidden={tab === 'no'}
                disabled={disabled}
                willOverwrite={willOverwrite}
                run={run}
            />
            <TranslateStatus translator={translator} target={tab} />
            <button type="button" onClick={() => translator.start({ willOverwrite, run })}>elsewhere</button>
            <p data-testid="running">{String(translator.running)}</p>
        </div>
    );
}

const renderForm = (props: Parameters<typeof Form>[0]) =>
    render(
        <DictionaryProvider locale="no">
            <Form {...props} />
        </DictionaryProvider>,
    );

/** A run that waits until its signal stops it. */
const untilAborted = (): TranslateRun => signal =>
    new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError'))));

describe('TranslateButton', () => {
    it('runs at once when nothing would be overwritten and shows the result', async () => {
        const run = vi.fn<TranslateRun>().mockResolvedValue('Ferdig');
        renderForm({ run, willOverwrite: () => false });

        await userEvent.click(screen.getByRole('button', { name: LABEL }));

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Ferdig'));
        expect(run).toHaveBeenCalledTimes(1);
    });

    it('asks first when text would be overwritten, and runs on confirm', async () => {
        const run = vi.fn<TranslateRun>().mockResolvedValue('Ferdig');
        renderForm({ run, willOverwrite: () => true });

        await userEvent.click(screen.getByRole('button', { name: LABEL }));

        const dialog = await screen.findByRole('dialog', { name: LABEL });
        expect(dialog).toHaveTextContent(text.overwriteConfirm);
        expect(run).not.toHaveBeenCalled();

        await userEvent.click(within(dialog).getByRole('button', { name: text.translate }));
        await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Ferdig'));
        expect(run).toHaveBeenCalledTimes(1);
    });

    it('runs nothing when the confirm is cancelled', async () => {
        const run = vi.fn<TranslateRun>().mockResolvedValue('Ferdig');
        renderForm({ run, willOverwrite: () => true });

        await userEvent.click(screen.getByRole('button', { name: LABEL }));
        await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Avbryt' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(run).not.toHaveBeenCalled();
        expect(screen.getByRole('status')).toBeEmptyDOMElement();
        expect(screen.getByRole('button', { name: LABEL })).toBeEnabled();
    });

    it('shows progress, and names the language when another tab is open', async () => {
        let progress!: (done: number, total: number) => void;
        renderForm({
            run: (_signal, onProgress) => {
                progress = onProgress;
                return new Promise(() => {});
            },
            willOverwrite: () => false,
        });

        await userEvent.click(screen.getByRole('button', { name: LABEL }));
        expect(screen.getByRole('status')).toHaveTextContent('Oversetter…');

        act(() => progress(2, 5));
        expect(screen.getByRole('status')).toHaveTextContent(/^2 av 5$/);
        expect(screen.getByTestId('running')).toHaveTextContent('true');

        await userEvent.click(screen.getByRole('button', { name: 'tab' }));
        expect(screen.getByRole('status')).toHaveTextContent('2 av 5 (English)');
        // Cancel stays on a tab where the button is hidden.
        expect(screen.getByRole('button', { name: text.cancel })).toBeInTheDocument();
    });

    it('stops the run on Cancel, shows nothing and moves focus to Cancel and back', async () => {
        let signal!: AbortSignal;
        const run = vi.fn<TranslateRun>(s => {
            signal = s;
            return untilAborted()(s, () => {});
        });
        renderForm({ run, willOverwrite: () => false });

        await userEvent.click(screen.getByRole('button', { name: LABEL }));
        await waitFor(() => expect(screen.getByRole('button', { name: text.cancel })).toHaveFocus());

        await act(async () => { await userEvent.click(screen.getByRole('button', { name: text.cancel })); });

        expect(signal.aborted).toBe(true);
        expect(await screen.findByRole('button', { name: LABEL })).toHaveFocus();
        expect(screen.getByRole('status')).toBeEmptyDOMElement();
        expect(screen.getByTestId('running')).toHaveTextContent('false');
    });

    it('shows the message of an error the run throws', async () => {
        renderForm({ run: () => Promise.reject(new Error('Translation is not set up')), willOverwrite: () => false });

        await userEvent.click(screen.getByRole('button', { name: LABEL }));

        await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Translation is not set up'));
    });

    it('says the translation failed when the error has no message', async () => {
        renderForm({ run: () => Promise.reject(new Error('')), willOverwrite: () => false });

        await userEvent.click(screen.getByRole('button', { name: LABEL }));

        await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(text.translateFailed));
    });

    it('leaves focus alone for a run started elsewhere', async () => {
        renderForm({ run: () => new Promise(() => {}), willOverwrite: () => false });
        const elsewhere = screen.getByRole('button', { name: 'elsewhere' });

        await userEvent.click(elsewhere);

        await screen.findByRole('button', { name: text.cancel });
        expect(elsewhere).toHaveFocus();
        expect(screen.getByRole('button', { name: text.cancel })).not.toHaveFocus();
    });

    it('keeps the result until it is closed', async () => {
        renderForm({ run: async () => 'Ferdig', willOverwrite: () => false });

        await userEvent.click(screen.getByRole('button', { name: LABEL }));
        await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Ferdig'));

        await userEvent.click(screen.getByRole('button', { name: text.close }));
        expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it('stops the run when the form unmounts', async () => {
        let signal!: AbortSignal;
        const { unmount } = renderForm({
            run: s => {
                signal = s;
                return untilAborted()(s, () => {});
            },
            willOverwrite: () => false,
        });

        await userEvent.click(screen.getByRole('button', { name: LABEL }));
        unmount();

        expect(signal.aborted).toBe(true);
    });

    it('does nothing while disabled', async () => {
        const run = vi.fn<TranslateRun>();
        renderForm({ run, willOverwrite: () => false, disabled: true });

        expect(screen.getByRole('button', { name: LABEL })).toBeDisabled();
        await userEvent.click(screen.getByRole('button', { name: LABEL }));
        expect(run).not.toHaveBeenCalled();
    });
});
