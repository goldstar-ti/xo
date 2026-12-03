import { createContext, useContext } from 'react';

/** Whether a screen is drawn inside a canvas widget, and which placed widget holds it. */
export const EmbedContext = createContext<{ embedded: boolean; widgetId?: string }>({ embedded: false });

/** The embed state of the nearest widget body, or `{ embedded: false }` on a page of its own. */
export const useEmbedded = () => useContext(EmbedContext);
