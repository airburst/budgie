// Deleted rows that never reach the server (SPEC.md 11.1).
//
// Start uploads live rows only. A deleted row stays on the device, unsent,
// with `hlc` NULL and `sync_dirty` 0: no other device can hold it (Join
// replaces local data), so nobody needs its tombstone. That is most of a
// first upload: the seeded deleted categories, and every row an import
// replaced.
//
// The exception is a deleted row that a sent row refers to (a transaction in
// a deleted category): the server copy must stay closed under references
// (SPEC.md 8.6), or every Join fails with `missing_reference`. So before
// each push, and at Start, any unsent row referred to by a dirty row is made
// dirty too, repeatedly, until nothing changes (a parent can refer to its
// own parent).
//
// "Unsent" is a deleted row with `hlc IS NULL AND sync_dirty = 0`. Every
// other deleted row has an HLC (sealed for a push, or applied from a pull) or
// is dirty (deleted since, waiting for its push).

import type { DatabaseTransaction } from "@/platform/database";
import type { PortableTable } from "@/services/portable-data";

/** Each referenced table and the local columns that refer to it (tables.json `references`). */
const REFERRERS: ReadonlyArray<
  readonly [PortableTable, ReadonlyArray<readonly [PortableTable, string]>]
> = [
  [
    "accounts",
    [
      ["transactions", "account_id"],
      ["account_reconciliations", "account_id"],
      ["scheduled_transactions", "account_id"],
      ["scheduled_transactions", "transfer_to_account_id"],
    ],
  ],
  [
    "categories",
    [
      ["categories", "parent_id"],
      ["transactions", "category_id"],
      ["scheduled_transactions", "category_id"],
      ["payees", "category_id"],
      ["envelope_categories", "category_id"],
    ],
  ],
  ["transactions", [["transactions", "transfer_transaction_id"]]],
  [
    "envelopes",
    [
      ["envelope_categories", "envelope_id"],
      ["budget_allocations", "envelope_id"],
      ["budget_transfers", "from_envelope_id"],
      ["budget_transfers", "to_envelope_id"],
    ],
  ],
];

/** Tables whose rows also carry a legacy `deleted` flag (SPEC.md 5.5). */
const LEGACY_DELETED_FLAG: ReadonlySet<PortableTable> = new Set([
  "accounts",
  "categories",
]);

/** SQL true for a deleted row of `table`. */
export const deletedCondition = (table: PortableTable): string =>
  LEGACY_DELETED_FLAG.has(table)
    ? "(deleted_at IS NOT NULL OR deleted = 1)"
    : "deleted_at IS NOT NULL";

/** Every reference column, for tests that check this list against tables.json. */
export const REFERENCE_COLUMNS = REFERRERS.flatMap(([target, referrers]) =>
  referrers.map(([table, column]) => ({ table, column, target })),
);

/**
 * Marks dirty (and unsealed, so it is sealed before the push) every unsent
 * row that a dirty row refers to, until the set is closed. Returns how many
 * rows were marked. `sync_rev` is bumped so the triggers do not take this for
 * a user edit.
 */
export const includeUnsentReferences = async (
  transaction: DatabaseTransaction,
): Promise<number> => {
  let total = 0;
  for (;;) {
    let marked = 0;
    for (const [target, referrers] of REFERRERS) {
      const referred = referrers
        .map(
          ([table, column]) =>
            `SELECT ${column} FROM ${table} WHERE sync_dirty = 1 AND ${column} IS NOT NULL`,
        )
        .join(" UNION ");
      const rows = await transaction.query<{ id: number }>({
        sql: `UPDATE ${target}
          SET sync_dirty = 1, sync_unsealed = 1, sync_rev = sync_rev + 1
          WHERE hlc IS NULL AND sync_dirty = 0 AND ${deletedCondition(target)}
            AND id IN (${referred})
          RETURNING id`,
      });
      marked += rows.length;
    }
    if (marked === 0) return total;
    total += marked;
  }
};
