import {
  ADMIN_OVERVIEW,
  MERCHANT_OVERVIEW,
  SIMULATED_ACCOUNTS,
  seedGenericCollections,
  seedTransactions,
  type Row,
  type SimAccount,
} from "@/mocks/fixtures";
import {
  seedApiKeys,
  seedProviders,
  seedReports,
  seedRoles,
  seedSettlements,
  seedTeam,
  seedWithdrawals,
} from "@/mocks/fixtures-domain";
import { seedStage2Collections } from "@/mocks/fixtures-stage2";

export type SimProfile = SimAccount["profile"];

export type ContactSubmission = {
  name: string;
  email: string;
  message: string;
  received_at: string;
};

export type SimStore = {
  currentUserId: string | null;
  profiles: Record<string, SimProfile>;
  transactions: Row[];
  generic: Record<string, Row[]>;
  apiKeys: Row[];
  providers: Row[];
  team: Row[];
  withdrawals: Row[];
  settlements: Row[];
  reports: Row[];
  roles: Row[];
  contactMessages: ContactSubmission[];
  /** Replay cache for Idempotency-Key, so a retried financial mutation never repeats its effect. */
  idempotent: Map<string, { status: number; body: Record<string, unknown> }>;
  counters: Record<string, number>;
  overview: { merchant: typeof MERCHANT_OVERVIEW; admin: typeof ADMIN_OVERVIEW };
};

function createStore(): SimStore {
  const store: SimStore = {
    currentUserId: null,
    profiles: Object.fromEntries(
      SIMULATED_ACCOUNTS.map((account) => [account.user_id, structuredClone(account.profile)]),
    ),
    transactions: seedTransactions(),
    generic: seedGenericCollections(),
    apiKeys: seedApiKeys(),
    providers: seedProviders(),
    team: seedTeam(),
    withdrawals: seedWithdrawals(),
    settlements: seedSettlements(),
    reports: seedReports(),
    roles: seedRoles(),
    contactMessages: [],
    idempotent: new Map(),
    counters: {},
    overview: { merchant: MERCHANT_OVERVIEW, admin: ADMIN_OVERVIEW },
  };
  seedStage2Collections(store);
  return store;
}

let store: SimStore = createStore();

export function getStore(): SimStore {
  return store;
}

export function resetSimulatedState(): void {
  store = createStore();
}

export function nextId(prefix: string): string {
  const next = (store.counters[prefix] ?? 0) + 1;
  store.counters[prefix] = next;
  return `sim_${prefix}_${String(next).padStart(3, "0")}`;
}

export function findAccount(userId: string | null): SimAccount | undefined {
  return SIMULATED_ACCOUNTS.find((account) => account.user_id === userId);
}
