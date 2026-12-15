import { computeLevel } from './level.js';

describe('computeLevel', () => {
  it('starts at Semilla', () => {
    expect(computeLevel(0)).toEqual({ name: 'Semilla', min: 0, nextAt: 10 });
  });
  it('promotes on threshold', () => {
    expect(computeLevel(10).name).toBe('Brote');
    expect(computeLevel(49.99).name).toBe('Brote');
    expect(computeLevel(50).name).toBe('Árbol');
  });
  it('has no next level at the top', () => {
    expect(computeLevel(1000)).toEqual({ name: 'Bosque', min: 150, nextAt: null });
  });
});
