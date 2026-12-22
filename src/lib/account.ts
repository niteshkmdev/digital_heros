/** Shared by the dashboard pages and the server: the filters of the orders list (D78). */
export const OPEN_VIEWS = ['all', 'open', 'completed'] as const;
export type OrdersView = (typeof OPEN_VIEWS)[number];
export const VIEW_LABELS: Record<OrdersView, string> = { all: 'All', open: 'Open', completed: 'Completed' };
