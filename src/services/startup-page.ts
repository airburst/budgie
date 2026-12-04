// The "open on launch" preference. The web app stores an in-app path
// (`/budget`, `/accounts/12`); BudgieMac exports a page name (`budget`) or
// `account:<UUID>`. Anything that is not an in-app path must never reach the
// router: a value with a scheme (`account:...`) is an external URL to it and
// throws "External navigation is not allowed", blanking the app.

/** BudgieMac sidebar page names and their web paths. */
const MAC_PAGES: Record<string, string> = {
  accounts: "/",
  scheduled: "/scheduled",
  budget: "/budget",
  reports: "/reports",
  categories: "/categories",
  payees: "/payees",
};

const MAC_ACCOUNT = "account:";

/** True for a same-app path such as `/budget`; false for URLs and `//host`. */
export const isInAppPath = (value: unknown): value is string =>
  typeof value === "string" && /^\/(?![/\\])[^\\:]*$/.test(value);

/**
 * The startup page as a web path, or undefined when it cannot be used.
 * `accountId` maps an account public id to its local id (BudgieMac's
 * `account:<UUID>`); without it, or if the account is unknown, an account
 * start page is dropped.
 */
export const toStartupPath = (
  value: unknown,
  accountId?: (publicId: string) => number | undefined,
): string | undefined => {
  if (typeof value !== "string") return undefined;
  if (value.startsWith(MAC_ACCOUNT)) {
    const id = accountId?.(value.slice(MAC_ACCOUNT.length));
    return id === undefined ? undefined : `/accounts/${id}`;
  }
  if (Object.hasOwn(MAC_PAGES, value)) return MAC_PAGES[value];
  return isInAppPath(value) ? value : undefined;
};
