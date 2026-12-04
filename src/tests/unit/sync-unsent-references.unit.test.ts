// @vitest-environment node
// The reference list that keeps unsent deleted rows closed under references
// (unsent-references.ts) must name every reference in the contract.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { REFERENCE_COLUMNS } from "@/services/sync/unsent-references";

type ContractTable = {
  tbl: string;
  fields: Array<{ name: string; references?: string }>;
};

const root = fileURLToPath(new URL("../../../", import.meta.url));
const contract = JSON.parse(
  readFileSync(`${root}sync-server/contract/tables.json`, "utf8"),
) as { tables: ContractTable[] };

/** `transferTransactionPublicId` -> `transfer_transaction_id`. */
const localColumn = (field: string) =>
  `${field.replace(/PublicId$/, "").replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)}_id`;

describe("unsent references", () => {
  it("lists exactly the contract's references, as local columns", () => {
    const expected = contract.tables.flatMap((table) =>
      table.fields
        .filter((field) => field.references)
        .map((field) => ({
          table: table.tbl,
          column: localColumn(field.name),
          target: field.references,
        })),
    );
    const key = (r: { table: string; column: string; target?: string }) =>
      `${r.table}.${r.column}->${r.target ?? ""}`;
    expect(REFERENCE_COLUMNS.map(key).sort()).toEqual(expected.map(key).sort());
  });
});
