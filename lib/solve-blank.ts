type Linear = { a: number; b: number };

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const next = x % y;
    x = y;
    y = next;
  }
  return x || 1;
}

function formatNumber(value: number): string | null {
  if (!Number.isFinite(value)) return null;
  const nearest = Math.round(value);
  if (Math.abs(value - nearest) < 1e-6) return String(nearest);
  for (let den = 2; den <= 16; den += 1) {
    const num = Math.round(value * den);
    if (Math.abs(num / den - value) > 1e-6) continue;
    const divisor = gcd(num, den);
    const top = num / divisor;
    const bottom = den / divisor;
    if (bottom === 1) return String(top);
    return `${top}/${bottom}`;
  }
  const rounded = Math.round(value * 1000) / 1000;
  return String(rounded);
}

function prepare(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[×·∙]/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/\s+/g, "")
    .replace(/(\d)\(/g, "$1*(")
    .replace(/\)(\d|[a-z])/g, ")*$1")
    .replace(/(\d)([a-z])/g, "$1*$2")
    .replace(/([a-z])(\d)/g, "$1*$2")
    .replace(/([a-z])\(/g, "$1*(");
}

function parseLinear(input: string): Linear | null {
  let index = 0;
  let variable: string | null = null;

  const peek = () => input[index];
  const eat = (char: string) => {
    if (input[index] !== char) return false;
    index += 1;
    return true;
  };

  const parseExpr = (): Linear | null => {
    let left = parseTerm();
    if (!left) return null;
    while (peek() === "+" || peek() === "-") {
      const op = input[index];
      index += 1;
      const right = parseTerm();
      if (!right) return null;
      left =
        op === "+"
          ? { a: left.a + right.a, b: left.b + right.b }
          : { a: left.a - right.a, b: left.b - right.b };
    }
    return left;
  };

  const parseTerm = (): Linear | null => {
    let left = parseFactor();
    if (!left) return null;
    while (peek() === "*" || peek() === "/") {
      const op = input[index];
      index += 1;
      const right = parseFactor();
      if (!right) return null;
      if (op === "*") {
        if (left.a !== 0 && right.a !== 0) return null;
        left =
          left.a === 0
            ? { a: left.b * right.a, b: left.b * right.b }
            : { a: left.a * right.b, b: left.b * right.b };
      } else {
        if (right.a !== 0 || Math.abs(right.b) < 1e-12) return null;
        left = { a: left.a / right.b, b: left.b / right.b };
      }
    }
    return left;
  };

  const parseFactor = (): Linear | null => {
    if (eat("+")) return parseFactor();
    if (eat("-")) {
      const value = parseFactor();
      return value ? { a: -value.a, b: -value.b } : null;
    }
    if (eat("(")) {
      const value = parseExpr();
      if (!value || !eat(")")) return null;
      return value;
    }
    if (/[a-z]/.test(peek() ?? "")) {
      const name = input[index];
      index += 1;
      if (variable && variable !== name) return null;
      variable = name;
      return { a: 1, b: 0 };
    }
    const start = index;
    while (/[0-9.]/.test(peek() ?? "")) index += 1;
    if (index === start) return null;
    const number = Number(input.slice(start, index));
    if (!Number.isFinite(number)) return null;
    return { a: 0, b: number };
  };

  const value = parseExpr();
  if (!value || index !== input.length) return null;
  return value;
}

function solvePiece(piece: string): string | null {
  let text = prepare(piece).replace(/;+$/g, "");
  text = text.replace(/([a-z])=$/g, "").replace(/=$/, "");
  if (!text || !/[+\-*/=a-z]/.test(text)) return null;

  const sides = text.split("=").filter((side) => side.length > 0);
  if (text.includes("=") && sides.length !== 2) return null;

  if (!text.includes("=")) {
    const value = parseLinear(text);
    if (!value || value.a !== 0) return null;
    return formatNumber(value.b);
  }

  const left = parseLinear(sides[0]);
  const right = parseLinear(sides[1]);
  if (!left || !right) return null;
  const slope = left.a - right.a;
  const intercept = left.b - right.b;
  if (Math.abs(slope) < 1e-9) return null;
  return formatNumber(-intercept / slope);
}

/** The value that belongs in the blank, checked by arithmetic rather than guessed. */
export function solveBlank(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  const pieces = text
    .split(/[;\n]+/)
    .map((piece) => piece.trim())
    .filter(Boolean);
  for (const piece of pieces) {
    const solved = solvePiece(piece);
    if (solved) return solved;
  }
  const algebra = text.match(/[0-9a-z()+\-*/^=.\s×÷−]{3,}/i);
  if (!algebra || algebra[0].trim() === text) return null;
  return solvePiece(algebra[0]);
}
