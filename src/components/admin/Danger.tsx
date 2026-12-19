/**
 * Gives the confirm button of a ConfirmDialog inside it the danger colour, through the button tokens
 * app-kit lets a scope override. The wrapper adds no box of its own.
 */
export default function Danger({ children }: { children: React.ReactNode }) {
    return (
        <div data-tone="danger" className="contents [--color-button-primary-bg:var(--color-red-600)] [--color-button-primary-text:var(--color-white)]">
            {children}
        </div>
    );
}
