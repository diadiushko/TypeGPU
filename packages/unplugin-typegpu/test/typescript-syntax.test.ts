import { describe, expect, test } from 'vitest';
import { babelTransform, unpluginTransform } from './transform.ts';

// NOTE: rollup plugins receive source code stripped of types

describe('as type', () => {
  test('babel', () => {
    const code = `
    const hello = (a: number, b: number | undefined) => {
      'use gpu';
      return a + (b as number);
    };
  `;

    expect(babelTransform(code)).toMatchInlineSnapshot(`
      "const hello = /*#__PURE__*/($ => (globalThis.__TYPEGPU_META__ ??= new WeakMap()).set($.f = (a: number, b: number | undefined) => {
        'use gpu';

        return __tsover_add(a, b as number);
      }, {
        v: 2,
        name: "hello",
        ast: {
          params: [{
            type: "i",
            name: "a"
          }, {
            type: "i",
            name: "b"
          }],
          body: [0, [[10, [1, "a", "+", "b"]]]]
        },
        externals: {}
      }) && $.f)({});"
    `);
  });
});

describe('function overloads', () => {
  const code = `\
import { d } from 'typegpu';

/** Doubles the value */
export function double(t: d.v2f): d.v2f;
export function double(t: d.v3f): d.v3f;
export function double(t: d.vecBase): d.vecBase {
  'use gpu';
  return t * 2;
}

function half(t: number): number;
function half(t: number) {
  'use gpu';
  return t / 2;
}
`;

  test('babel', () => {
    expect(babelTransform(code)).toMatchInlineSnapshot(`
      "let half = /*#__PURE__*/($ => (globalThis.__TYPEGPU_META__ ??= new WeakMap()).set($.f = function half(t: number) {
        'use gpu';

        return __tsover_div(t, 2);
      }, {
        v: 2,
        name: "half",
        ast: {
          params: [{
            type: "i",
            name: "t"
          }],
          body: [0, [[10, [1, "t", "/", [5, "2"]]]]]
        },
        externals: {}
      }) && $.f)({});
      let double = /*#__PURE__*/($ => (globalThis.__TYPEGPU_META__ ??= new WeakMap()).set($.f = function double(t: d.vecBase) {
        'use gpu';

        return __tsover_mul(t, 2);
      }, {
        v: 2,
        name: "double",
        ast: {
          params: [{
            type: "i",
            name: "t"
          }],
          body: [0, [[10, [1, "t", "*", [5, "2"]]]]]
        },
        externals: {}
      }) && $.f)({});
      import { d } from 'typegpu';

      /** Doubles the value */
      export function double(t: d.v2f): d.v2f;
      export function double(t: d.v3f): d.v3f;
      export { double };
      function half(t: number): number;"
    `);
  });

  test('unplugin, before types are stripped', async () => {
    expect(await unpluginTransform(code, 'file.ts')).toMatchInlineSnapshot(`
      "let half = (/*#__PURE__*/($ => (globalThis.__TYPEGPU_META__ ??= new WeakMap()).set($.f = (function half(t: number) {
        'use gpu';
        return __tsover_div(t, 2);
      }), {
          v: 2,
          name: "half",
          ast: {"params":[{"type":"i","name":"t"}],"body":[0,[[10,[1,"t","/",[5,"2"]]]]]},
          externals: {}
        }) && $.f)({}));

      export let double = (/*#__PURE__*/($ => (globalThis.__TYPEGPU_META__ ??= new WeakMap()).set($.f = (function double(t: d.vecBase): d.vecBase {
        'use gpu';
        return __tsover_mul(t, 2);
      }), {
          v: 2,
          name: "double",
          ast: {"params":[{"type":"i","name":"t"}],"body":[0,[[10,[1,"t","*",[5,"2"]]]]]},
          externals: {}
        }) && $.f)({}));

      import { d } from 'typegpu';

      /** Doubles the value */






      "
    `);
  });
});
