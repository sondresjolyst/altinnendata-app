// The order links the API sends carry a token that opens the order. The pages take it out of the address as they open,
// and keep it in sessionStorage for this tab, so a reload still works.

/** The sessionStorage key with the token of the last return page opened in this tab. */
export const RETURN_TOKEN_KEY = 'shop-return-token';

/** The sessionStorage key with the token of the last pay link opened in this tab. */
export const PAY_TOKEN_KEY = 'shop-pay-token';

/** Keeps a token for this tab. Storage that is full or blocked keeps nothing, and the page still works until a reload. */
export function rememberToken(key: string, token: string): void {
    try {
        window.sessionStorage.setItem(key, token);
    } catch {
        // Nothing is kept, so a reload shows the page without its order.
    }
}

/** The token kept for this tab, or null when there is none or storage is blocked. */
export function rememberedToken(key: string): string | null {
    try {
        return window.sessionStorage.getItem(key);
    } catch {
        return null;
    }
}
