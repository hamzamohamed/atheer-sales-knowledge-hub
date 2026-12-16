/**
 * Safe, deterministic arithmetic expression evaluator for parametric product rules.
 * No `eval`/`Function`: a small tokenizer + recursive-descent parser.
 *
 * Supported: numbers, variables, + - * / %, parentheses, unary minus,
 * comparisons (> < >= <= == !=) returning 1/0, logical && || returning 1/0,
 * functions: ceil, floor, round, min, max, abs, if(cond, a, b).
 */

type Token =
  | { t: "num"; v: number }
  | { t: "id"; v: string }
  | { t: "op"; v: string }
  | { t: "(" }
  | { t: ")" }
  | { t: "," };

export class ExpressionError extends Error {}

const OPS = [">=", "<=", "==", "!=", "&&", "||", "+", "-", "*", "/", "%", ">", "<"];

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      const n = Number(src.slice(i, j));
      if (!Number.isFinite(n)) throw new ExpressionError(`Invalid number "${src.slice(i, j)}"`);
      out.push({ t: "num", v: n });
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++;
      out.push({ t: "id", v: src.slice(i, j) });
      i = j;
      continue;
    }
    if (c === "(") { out.push({ t: "(" }); i++; continue; }
    if (c === ")") { out.push({ t: ")" }); i++; continue; }
    if (c === ",") { out.push({ t: "," }); i++; continue; }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (op) { out.push({ t: "op", v: op }); i += op.length; continue; }
    throw new ExpressionError(`Unexpected character "${c}" in "${src}"`);
  }
  return out;
}

const FUNCS: Record<string, (args: number[]) => number> = {
  ceil: ([a]) => Math.ceil(a),
  floor: ([a]) => Math.floor(a),
  round: ([a]) => Math.round(a),
  abs: ([a]) => Math.abs(a),
  min: (a) => Math.min(...a),
  max: (a) => Math.max(...a),
  if: ([c, a, b]) => (c ? a : b),
};

const PRECEDENCE: Record<string, number> = {
  "||": 1, "&&": 2,
  "==": 3, "!=": 3,
  ">": 4, "<": 4, ">=": 4, "<=": 4,
  "+": 5, "-": 5,
  "*": 6, "/": 6, "%": 6,
};

export function evaluate(src: string, vars: Record<string, number>): number {
  const tokens = tokenize(String(src));
  let pos = 0;
  const peek = () => tokens[pos];

  function primary(): number {
    const tok = tokens[pos++];
    if (!tok) throw new ExpressionError(`Unexpected end of expression "${src}"`);
    if (tok.t === "num") return tok.v;
    if (tok.t === "op" && tok.v === "-") return -primary();
    if (tok.t === "op" && tok.v === "+") return primary();
    if (tok.t === "(") {
      const v = expr(0);
      if (tokens[pos++]?.t !== ")") throw new ExpressionError(`Missing ")" in "${src}"`);
      return v;
    }
    if (tok.t === "id") {
      if (peek()?.t === "(") {
        const fn = FUNCS[tok.v];
        if (!fn) throw new ExpressionError(`Unknown function "${tok.v}"`);
        pos++;
        const args: number[] = [];
        if (peek()?.t !== ")") {
          for (;;) {
            args.push(expr(0));
            if (peek()?.t === ",") { pos++; continue; }
            break;
          }
        }
        if (tokens[pos++]?.t !== ")") throw new ExpressionError(`Missing ")" after ${tok.v}(…)`);
        if (tok.v === "if" && args.length !== 3) throw new ExpressionError("if() needs 3 arguments");
        return fn(args);
      }
      if (!(tok.v in vars)) throw new ExpressionError(`Unknown variable "${tok.v}"`);
      return vars[tok.v];
    }
    throw new ExpressionError(`Unexpected token in "${src}"`);
  }

  function expr(minPrec: number): number {
    let left = primary();
    for (;;) {
      const tok = peek();
      if (!tok || tok.t !== "op") break;
      const prec = PRECEDENCE[tok.v];
      if (prec === undefined || prec < minPrec) break;
      pos++;
      const right = expr(prec + 1);
      switch (tok.v) {
        case "+": left = left + right; break;
        case "-": left = left - right; break;
        case "*": left = left * right; break;
        case "/":
          if (right === 0) throw new ExpressionError(`Division by zero in "${src}"`);
          left = left / right; break;
        case "%": left = left % right; break;
        case ">": left = left > right ? 1 : 0; break;
        case "<": left = left < right ? 1 : 0; break;
        case ">=": left = left >= right ? 1 : 0; break;
        case "<=": left = left <= right ? 1 : 0; break;
        case "==": left = left === right ? 1 : 0; break;
        case "!=": left = left !== right ? 1 : 0; break;
        case "&&": left = left && right ? 1 : 0; break;
        case "||": left = left || right ? 1 : 0; break;
      }
    }
    return left;
  }

  const result = expr(0);
  if (pos !== tokens.length) throw new ExpressionError(`Unexpected trailing input in "${src}"`);
  if (!Number.isFinite(result)) throw new ExpressionError(`Expression "${src}" is not finite`);
  return result;
}

/** Validates syntax and variable names without real values. */
export function checkExpression(src: string, varNames: string[]): string | null {
  try {
    evaluate(src, Object.fromEntries(varNames.map((n) => [n, 1])));
    return null;
  } catch (e) {
    if (e instanceof ExpressionError && e.message.startsWith("Division by zero")) return null;
    return (e as Error).message;
  }
}
