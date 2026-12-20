import { useState } from 'react';
import { identifyTikTok } from '@sjolystinnovation/app-kit/consent';
import { toast } from '@sjolystinnovation/app-kit/toast';
import ContactService from '@/services/contactService';
import { ContactInput } from '@/lib/validation';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { trackContact } from '@/lib/pixelEvents';
import { toE164 } from '@/lib/phone';

// One send path for the contact form and the contact box. The input must already be validated.
// The box shows its own thanks, so it turns the success toast off.
export function useSendContact({ toastOnSuccess = true }: { toastOnSuccess?: boolean } = {}) {
    const { dict, locale } = useDictionary();
    const [submitting, setSubmitting] = useState(false);

    const send = async (input: ContactInput): Promise<boolean> => {
        setSubmitting(true);
        let sent = false;
        try {
            await ContactService.send({ ...input, locale });
            sent = true;
            if (toastOnSuccess) toast.success(dict.contact.sent);
        } catch {
            toast.error(dict.contact.failed);
        } finally {
            setSubmitting(false);
        }
        if (!sent) return false;
        // Only once the API took the message, and outside the send, so a pixel can never show the failure text.
        // TikTok's Advanced Matching goes right above the event, as TikTok asks. A phone number that is not Norwegian
        // gives no E.164 number, so it is left out.
        try {
            identifyTikTok({ email: input.email, phoneNumber: toE164(input.phone) });
            trackContact();
        } catch {
            // The message is sent. A failing pixel changes nothing for the visitor.
        }
        return true;
    };

    return { submitting, send };
}
