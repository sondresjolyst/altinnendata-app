"use client";

import PageSectionsEditor from '@/components/PageSectionsEditor';
import { defaultSections } from '@/lib/defaultSections';
import { useDictionary } from '@/i18n/DictionaryProvider';

export default function AdminContentPage() {
    const { dict } = useDictionary();
    return <PageSectionsEditor page="home" defaults={defaultSections} title={dict.admin.content} savedMessage={dict.admin.frontPageSaved} />;
}
