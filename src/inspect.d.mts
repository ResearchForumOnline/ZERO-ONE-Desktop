type Operation = "primary" | "candidate" | "difference" | "flips" | "activation" | "weight" |
  "offset16" | "twos5" | "mixed_product" | "mixed_dot" | "main";

export function zmathNumber(name: Operation, ...values: number[]): number;
