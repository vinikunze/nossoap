import { describe, expect, it } from 'vitest';
import { ajeitarMovel, area, girarFrente, PAREDE, type Caixa, type Ret } from '../shared/planta';

const sala = area('sala')!;
const x0 = sala.ret.x + PAREDE / 2, x1 = sala.ret.x + sala.ret.w - PAREDE / 2;
const z0 = sala.ret.z + PAREDE / 2;
const meioX = sala.ret.x + sala.ret.w / 2, meioZ = sala.ret.z + sala.ret.d / 2;
const caixa = (id: string, ret: Ret, extra: Partial<Caixa> = {}): Caixa => ({ id, nome: id, ret, y: 0, h: 0.8, sujeito: true, ...extra });
const cruza = (a: Ret, b: Ret) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.01 && Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z) > 0.01;

describe('móveis que se ajeitam no Arrumar', () => {
  const sofa = { chave: 'sofa', modelo: 'sofa' as const, frente: 'x+' as const, rot: 0, w: 0.9, d: 2.0 };

  it('perto da parede, o sofá encosta e vira de costas para ela', () => {
    const r = ajeitarMovel(sala, [], sofa, x1 - 0.6, meioZ);
    expect(girarFrente('x+', r.rot)).toBe('x-');
    expect(r.x + r.w / 2).toBeCloseTo(x1, 3);
    // Na parede de z, gira um quarto: largura e fundo trocam.
    const r2 = ajeitarMovel(sala, [], sofa, meioX, z0 + 0.6);
    expect(girarFrente('x+', r2.rot)).toBe('z+');
    expect([r2.w, r2.d]).toEqual([2.0, 0.9]);
    expect(r2.z - r2.d / 2).toBeCloseTo(z0, 3);
  });

  it('longe das paredes, fica onde foi solto e não gira', () => {
    const r = ajeitarMovel(sala, [], sofa, meioX, meioZ);
    expect(r).toMatchObject({ x: meioX, z: meioZ, rot: 0 });
  });

  it('não entra em outro móvel: escorrega pela parede até o vão livre', () => {
    const rack: Ret = { x: x0, z: z0, w: 0.45, d: 1.0 };
    const r = ajeitarMovel(sala, [caixa('rack', rack, { modelo: 'rack' })], sofa, x0 + 0.5, z0 + 1.5);
    const ret = { x: r.x - r.w / 2, z: r.z - r.d / 2, w: r.w, d: r.d };
    expect(cruza(ret, rack)).toBe(false);
    expect(r.x - r.w / 2).toBeCloseTo(x0, 3); // continua na parede
  });

  it('tapete passa por baixo, e cadeiras podem ficar junto da mesa', () => {
    const mesa: Ret = { x: meioX - 0.5, z: meioZ - 0.4, w: 1.0, d: 0.8 };
    const caixas = [caixa('mesa', mesa, { modelo: 'mesa' })];
    const t = ajeitarMovel(sala, caixas, { chave: 'tapete', modelo: 'tapete', rot: 0, w: 1.4, d: 2.0 }, meioX, meioZ);
    expect([t.x, t.z]).toEqual([meioX, meioZ]);
    const c = ajeitarMovel(sala, caixas, { chave: 'cadeiras', modelo: 'cadeiras', frente: 'x+', rot: 0, w: 1.2, d: 1.0 }, meioX, meioZ);
    expect([c.x, c.z, c.rot]).toEqual([meioX, meioZ, 0]);
  });
});
