// Gives every page its own browser-tab title (also used for bookmarks,
// history and search results). The landing page uses the site's full title;
// other pages use "<page> | Your Name".
import { useEffect } from 'react';

export const SITE_NAME = 'Your Name';
export const HOME_TITLE = `${SITE_NAME} | Your Job Title`;

export const pageTitle = (title?: string) => (title ? `${title} | ${SITE_NAME}` : HOME_TITLE);

export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = pageTitle(title);
  }, [title]);
}
