export type ProposedSession = {
  user_id: string;
  merchant_id?: string;
  email: string;
  display_name?: string;
  role: "merchant" | "admin";
  permissions: string[];
};

export type ProposedPagination = {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
};

export type ProposedList<T> = {
  data: T[];
  meta: ProposedPagination;
};

export type ProposedRecord = Record<string, unknown>;

export type ProposedOverview = {
  metrics: Array<{ key: string; label: string; value: number; change_percent?: number }>;
  series: Array<{ label: string; value: number }>;
  recent_transactions: ProposedRecord[];
};
