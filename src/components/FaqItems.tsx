import type { FaqItem } from '@/services/faqService';

/** A blank line starts a new paragraph. A single line break stays a line break. */
export const paragraphs = (answer: string) => answer.split(/\n\s*\n/).map(p => p.trim()).filter(p => p !== '');

/** The answer as paragraphs, in the style of the FAQ page. */
export function FaqAnswer({ answer, className = 'mt-2 space-y-3 text-gray-700 leading-relaxed' }: { answer: string; className?: string }) {
    return (
        <div className={className}>
            {paragraphs(answer).map((text, n) => (
                <p key={n} className="whitespace-pre-line break-words">{text}</p>
            ))}
        </div>
    );
}

/** The questions as cards on the FAQ page. Each card is the target of its anchor. */
export default function FaqItems({ items, className = 'space-y-4' }: { items: FaqItem[]; className?: string }) {
    return (
        <div className={className}>
            {items.map(item => (
                // scroll-mt keeps the question clear of the sticky navbar when the page opens at its anchor.
                <section key={item.id} id={item.anchor} className="scroll-mt-24 rounded-2xl border border-gray-200 p-5 sm:p-6">
                    <h2 className="text-lg font-bold text-gray-900 break-words">{item.question}</h2>
                    <FaqAnswer answer={item.answer} />
                </section>
            ))}
        </div>
    );
}
