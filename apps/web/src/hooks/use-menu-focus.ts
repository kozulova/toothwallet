import { useRef } from 'react';

/**
 * A closing menu gives the focus back to its button. After choosing a link, the focus belongs to
 * the title of the new page instead. Pass the result to the menu and its content.
 */
export function useMenuFocus() {
  const openedAt = useRef('');

  return {
    onOpenChange: (open: boolean) => {
      if (open) openedAt.current = window.location.pathname;
    },
    onCloseAutoFocus: (event: Event) => {
      if (window.location.pathname !== openedAt.current) event.preventDefault();
    },
  };
}
