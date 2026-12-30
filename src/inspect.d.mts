type Operation = "primary" | "candidate" | "inspection_status" | "difference" | "flips" | "activation" | "weight" |
  "flip_bit" | "changed_bit" | "edit_candidate" |
  "offset16" | "twos5" | "mixed_product" | "mixed_dot" | "misread_product" | "misread_dot" | "comparison" | "main";

export function zmathNumber(name: Operation, ...values: number[]): number;
