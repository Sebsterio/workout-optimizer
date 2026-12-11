import { expect, it } from "vitest";

it.fails(
  "#185: throwaway test-guard check with a wrapped title",
  () => {
    expect(1).toBe(2);
  },
);
