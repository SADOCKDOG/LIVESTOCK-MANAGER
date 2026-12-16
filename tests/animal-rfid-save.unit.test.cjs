const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const animalesSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'animales.js'), 'utf8');

function createDB(animal) {
  const animals = new Map(animal ? [[Number(animal.id), { ...animal }]] : []);
  let nextId = 30;
  return {
    animals,
    async get(store, id) { return store === 'animales' ? animals.get(Number(id)) || null : null; },
    async getAllFromIndex(store, index, value) {
      if (store === 'especie_tipo_identificador') return [
        { especieId: 1, tipoIdentificadorId: 16, formato: 'bovino_fisico' },
        { especieId: 2, tipoIdentificadorId: 16, formato: 'porcino_marca_explotacion' },
        { especieId: 3, tipoIdentificadorId: 2, formato: 'ovino_caprino_eid' },
        { especieId: 4, tipoIdentificadorId: 4, formato: 'ovino_caprino_eid' },
        { especieId: 5, tipoIdentificadorId: 3, formato: 'equino_microchip' },
        { especieId: 5, tipoIdentificadorId: 4, casos: [{ id: 'crotal_boton_carne_directo', formato: 'equino_visual' }] },
      ].filter(row => row.especieId === value);
      if (store !== 'animales') return [];
      return [...animals.values()].filter((row) => row[index] === value);
    },
    async getAll(store) { return store === 'animales' ? [...animals.values()] : []; },
    async getFromIndex() { return null; },
    async put(store, row) { assert.equal(store, 'animales'); animals.set(Number(row.id), { ...row }); },
    async add(store, row) {
      assert.equal(store, 'animales');
      const id = row.id == null ? nextId++ : Number(row.id);
      animals.set(id, { ...row, id });
      return id;
    },
  };
}

function loadAnimales(animal = null) {
  const db = createDB(animal);
  const window = { db };
  const context = vm.createContext({ window, console });
  for (const script of ['error-handler.js', 'equine-identification-rules.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', script), 'utf8'), context);
  }
  window.ErrorHandler.tryAsync = operation => operation();
  vm.runInContext(animalesSource, context);
  window.Animales._registrarEventoCenso = async () => {};
  return { animales: window.Animales, db };
}

const bovinoHeredado = (overrides = {}) => ({
  id: 16,
  numero_identificacion: 'ES123456789016',
  especie: 'Vacas',
  especieId: 1,
  tipoIdentificadorId: 16,
  fecha_nacimiento: '2022-01-01',
  rfid_codigo: 'chip-historico',
  estado: 'activo',
  ...overrides,
});

test('al cambiar el RFID de un bovino heredado, save valida el ISO aunque conserve el crotal', async () => {
  const original = bovinoHeredado();
  const { animales, db } = loadAnimales(original);

  await assert.rejects(
    animales.save({ ...original, rfid_codigo: '12345678912345678912345' }),
    /ISO 11784/
  );

  assert.equal((await db.get('animales', original.id)).rfid_codigo, original.rfid_codigo);
});

test('un alta bovina con RFID informado debe respetar ISO aunque la fecha sea heredada', async () => {
  const { animales, db } = loadAnimales();

  await assert.rejects(
    animales.save({
      numero_identificacion: 'ES123456789029',
      especie: 'Vacas',
      especieId: 1,
      tipoIdentificadorId: 16,
      fecha_nacimiento: '2022-01-01',
      rfid_codigo: '12345678912345678912345',
    }),
    /ISO 11784/
  );

  assert.equal((await db.getAll('animales')).length, 0);
});

test('al cambiar a un RFID bovino ISO válido en ficha heredada, save conserva el crotal y persiste el chip', async () => {
  const original = bovinoHeredado();
  const rfid = '10020000724220112345678';
  const { animales, db } = loadAnimales(original);

  await animales.save({ ...original, rfid_codigo: rfid });

  assert.equal((await db.get('animales', original.id)).numero_identificacion, original.numero_identificacion);
  assert.equal((await db.get('animales', original.id)).rfid_codigo, rfid);
});

test('al guardar ficha heredada sin cambiar su RFID histórico, save no lo revalida', async () => {
  const original = bovinoHeredado();
  const { animales, db } = loadAnimales(original);

  await animales.save({ ...original, notas: 'edición sin tocar identificadores' });

  assert.equal((await db.get('animales', original.id)).rfid_codigo, original.rfid_codigo);
});

test('un bovino moderno no puede guardar si se elimina el RFID obligatorio aunque el crotal no cambie', async () => {
  const original = bovinoHeredado({
    numero_identificacion: 'ES220112345678',
    fecha_nacimiento: '2025-06-30',
    tipo_identificacion: 'Completa (EID + Visual)',
    rfid_codigo: '10020000724220112345678',
  });
  const { animales, db } = loadAnimales(original);

  await assert.rejects(
    animales.save({ ...original, rfid_codigo: '' }),
    /requiere el código electrónico ISO 11784/
  );

  assert.equal((await db.get('animales', original.id)).rfid_codigo, original.rfid_codigo);
});

const ovino = { especieId: 3, tipoIdentificadorId: 2, numero_identificacion: 'ES240112345678' };
const microchip = { especieId: 5, tipoIdentificadorId: 3, numero_identificacion: '724210112345678' };
const errorChip = error => error.details?.field === 'rfid_codigo';

for (const [nombre, ficha, valido] of [
  ['porcino', { especieId: 2, tipoIdentificadorId: 16, numero_identificacion: 'ES410010000001' }, '10030000724230112345678'],
  ['ovino', ovino, '10040000724240112345678'],
  ['caprino', { ...ovino, especieId: 4, tipoIdentificadorId: 4 }, '17040000724240112345678'],
  ['equino', microchip, '10010000724210112345678'],
]) {
  test(`${nombre}: solo persiste chips del formato y especie correctos`, async () => {
    const { animales, db } = loadAnimales();
    for (const rfid_codigo of ['CHIP-INVENTADO', '---', valido.slice(1), valido + '0', '10020000724220112345678', valido.replace('0724', '0725'), valido.slice(0, 13) + '20' + valido.slice(15)]) {
      await assert.rejects(animales.save({ ...ficha, rfid_codigo }), errorChip, rfid_codigo);
    }
    assert.equal(db.animals.size, 0);
    const id = await animales.save({ ...ficha, rfid_codigo: valido.slice(0, 11) + ' - ' + valido.slice(11) });
    assert.equal(db.animals.get(id).rfid_codigo, valido);
  });
  test(`${nombre}: el chip opcional puede quedar vacío`, async () => {
    const { animales, db } = loadAnimales();
    await animales.save({ ...ficha, rfid_codigo: '' });
    assert.equal(db.animals.size, 1);
  });
}

test('ovino: el chip debe corresponder al código individual ES24, también al editar solo el crotal', async () => {
  const original = { ...ovino, id: 8, rfid_codigo: '10040000724240112345678' };
  const { animales } = loadAnimales(original);
  await assert.rejects(animales.save({ ...original, numero_identificacion: 'ES240212345678' }), errorChip);
  await assert.rejects(animales.save({ ...original, rfid_codigo: '10040000724240112345679' }), errorChip);
});

test('una ficha ovina conserva el chip histórico, pero no permite sustituirlo por otro inválido ni trasladarlo a otra especie', async () => {
  const original = { ...ovino, id: 7, rfid_codigo: ' viejo-chip ' };
  const { animales, db } = loadAnimales(original);
  await animales.save({ ...original, notas: 'revisión', rfid_codigo: 'viejo-chip' });
  assert.equal(db.animals.get(7).rfid_codigo, ' viejo-chip ');
  await assert.rejects(animales.save({ ...original, rfid_codigo: 'otro-chip' }), errorChip);
  await assert.rejects(animales.save({ ...original, especieId: 4, tipoIdentificadorId: 4 }), errorChip);
  assert.equal(db.animals.get(7).rfid_codigo, ' viejo-chip ');
});

test('equino: las 15 cifras locales no sustituyen al transpondedor obligatorio del botón', async () => {
  const { animales } = loadAnimales();
  const boton = { especieId: 5, tipoIdentificadorId: 4, casoIdentificacion: 'crotal_boton_carne_directo', fecha_nacimiento: '2026-01-01', numero_identificacion: 'ES210112345678' };
  for (const rfid_codigo of ['', microchip.numero_identificacion]) {
    await assert.rejects(animales.save({ ...boton, rfid_codigo }), errorChip);
  }
  await animales.save({ ...boton, rfid_codigo: '10010000724210112345678' });
  await animales.save({ ...microchip, rfid_codigo: microchip.numero_identificacion });
});
