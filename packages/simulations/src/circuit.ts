export function circuitCurrent(voltage: number, resistance: number, closed: boolean): number {
  if (!Number.isFinite(voltage) || voltage < 0 || voltage > 24 ||
      !Number.isFinite(resistance) || resistance < 1 || resistance > 10000000) {
    throw new RangeError("ولتاژ باید بین صفر و ۲۴ ولت و مقاومت بین ۱ و ۱۰ میلیون اهم باشد.");
  }
  return closed ? voltage / resistance : 0;
}
