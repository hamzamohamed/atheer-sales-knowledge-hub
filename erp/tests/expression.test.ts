import { describe, expect, it } from "vitest";
import { evaluate, checkExpression } from "@/lib/pricing/expression";

describe("expression evaluator", () => {
  it("respects precedence and parentheses", () => {
    expect(evaluate("2 + 3 * 4", {})).toBe(14);
    expect(evaluate("(2 + 3) * 4", {})).toBe(20);
    expect(evaluate("10 - 4 - 3", {})).toBe(3);
    expect(evaluate("-W + 5", { W: 2 })).toBe(3);
  });
  it("supports functions and conditionals", () => {
    expect(evaluate("if(W > 600, 2, 1)", { W: 601 })).toBe(2);
    expect(evaluate("if(W > 600, 2, 1)", { W: 600 })).toBe(1);
    expect(evaluate("max(2, ceil(W / 500))", { W: 1600 })).toBe(4);
    expect(evaluate("W >= 1 && H < 2", { W: 1, H: 1 })).toBe(1);
  });
  it("rejects unknown identifiers, unsafe input and division by zero", () => {
    expect(() => evaluate("process.exit()", {})).toThrow();
    expect(() => evaluate("X + 1", {})).toThrow(/Unknown variable/);
    expect(() => evaluate("1 / 0", {})).toThrow(/Division by zero/);
    expect(checkExpression("W *", ["W"])).toMatch(/end of expression/);
    expect(checkExpression("W * 2", ["W"])).toBeNull();
  });
});
