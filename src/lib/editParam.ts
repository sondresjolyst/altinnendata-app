/**
 * The id in `?edit=` of the address, or null when it is missing or not a positive whole number.
 * The parameter is removed from the address, so a reload does not open the item again.
 */
export function takeEditParam(): number | null {
    const url = new URL(window.location.href);
    const raw = url.searchParams.get('edit');
    if (raw === null) return null;
    url.searchParams.delete('edit');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    const id = Number(raw);
    return Number.isInteger(id) && id > 0 ? id : null;
}
