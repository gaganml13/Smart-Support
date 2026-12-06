// The order of tickets in the last inbox view, so J/K in the ticket view can step to the
// previous/next ticket and Esc can return to the same filtered list.
let state = { ids: [], listUrl: '/inbox', label: 'Inbox' };

/** @param {string} label shown on the ticket view's back button, e.g. "Escalated" */
export const setTicketList = (ids, listUrl, label = 'Inbox') => {
  state = { ids, listUrl, label };
};

export const getListUrl = () => state.listUrl;
export const getListLabel = () => state.label;

/** @returns {{prev: string|null, next: string|null, index: number, total: number}} */
export function neighbours(id) {
  const index = state.ids.indexOf(id);
  return {
    index,
    total: state.ids.length,
    prev: index > 0 ? state.ids[index - 1] : null,
    next: index > -1 && index < state.ids.length - 1 ? state.ids[index + 1] : null,
  };
}
