export type Resistor = { from: string; to: string; ohms: number };
const node = /^[a-zA-Z0-9_-]{1,16}$/;

export function solveNetwork(volts: number, resistors: readonly Resistor[]) {
  if (!Number.isFinite(volts) || volts < 0 || volts > 24 || resistors.length < 1 || resistors.length > 64 ||
      resistors.some(({ from, to, ohms }) => !node.test(from) || !node.test(to) || from === to ||
        !Number.isFinite(ohms) || ohms < 1 || ohms > 10_000_000)) throw new RangeError("Invalid circuit inputs");
  const known = new Map([["plus", volts], ["ground", 0]]);
  const connected = new Set(known.keys());
  for (const point of connected) {
    for (const { from, to } of resistors) {
      if (from === point) connected.add(to);
      if (to === point) connected.add(from);
    }
  }
  const internal = [...connected].filter((point) => !known.has(point));
  const index = new Map(internal.map((point, row) => [point, row]));
  const count = internal.length;
  const matrix = internal.map(() => Array<number>(count + 1).fill(0));
  for (const { from, to, ohms } of resistors) {
    const g = 1 / ohms;
    for (const [current, other] of [[from, to], [to, from]]) {
      const row = index.get(current);
      if (row === undefined) continue;
      matrix[row][row] += g;
      const column = index.get(other);
      if (column === undefined) matrix[row][count] += g * known.get(other)!;
      else matrix[row][column] -= g;
    }
  }
  for (let column = 0; column < count; column++) {
    let pivot = column;
    for (let row = column + 1; row < count; row++) if (Math.abs(matrix[row][column]) > Math.abs(matrix[pivot][column])) pivot = row;
    [matrix[column], matrix[pivot]] = [matrix[pivot], matrix[column]];
    const divisor = matrix[column][column];
    if (Math.abs(divisor) < 1e-14) throw new RangeError("Circuit cannot be solved at this precision");
    for (let k = column; k <= count; k++) matrix[column][k] /= divisor;
    for (let row = 0; row < count; row++) {
      if (row === column) continue;
      const factor = matrix[row][column];
      for (let k = column; k <= count; k++) matrix[row][k] -= factor * matrix[column][k];
    }
  }
  for (const [row, point] of internal.entries()) known.set(point, matrix[row][count]);
  const branches = resistors.map(({ from, to, ohms }) => {
    const open = !known.has(from);
    const voltage = open ? 0 : known.get(from)! - known.get(to)!;
    return { from, to, voltage, amps: voltage / ohms, watts: voltage ** 2 / ohms, floating: open };
  });
  const supply = branches.reduce((sum, branch) => sum + (branch.from === "plus" ? branch.amps : branch.to === "plus" ? -branch.amps : 0), 0);
  return { nodes: [...known], branches, supply };
}
