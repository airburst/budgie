import { memo } from "react";

const GBP = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
});

type AmountProps = {
  value: number;
};

/**
 * The value rounded to whole pence, with negative zero made positive. Sums of
 * decimal amounts (running balances) leave tiny negatives such as -1e-13,
 * which would otherwise show as a red "-£0.00".
 */
export const toPence = (value: number): number => {
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
};

export const Amount = memo(function Amount({ value }: AmountProps) {
  const pence = toPence(value);
  const color = pence >= 0 ? "text-green-600" : "text-red-600";
  return <span className={color}>{GBP.format(pence)}</span>;
});
