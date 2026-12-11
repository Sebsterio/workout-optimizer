import { expect, it } from "vitest";

it.fails(
  "throwaway test-guard check with no issue in its wrapped title",
  () => {
    expect(1).toBe(2);
  },
);
