"use client";

import PageSectionsEditor from '@/components/PageSectionsEditor';
import { defaultAboutSections } from '@/lib/defaultSections';
import { useDictionary } from '@/i18n/DictionaryProvider';

export default function AdminAboutPage() {
    const { dict } = useDictionary();
    return <PageSectionsEditor page="about" defaults={defaultAboutSections} title={dict.admin.about} savedMessage={dict.admin.aboutSaved} />;
}
