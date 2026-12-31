import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, expect, it } from 'vitest'

// Runs the real migrations in an in-process Postgres with a stand-in for Supabase's auth schema.
const ME = '00000000-0000-0000-0000-000000000001'
const OTHER = '00000000-0000-0000-0000-000000000002'
const db = new PGlite()

async function as(role: 'anon' | 'authenticated', uid: string, sql: string) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}; set local request.uid = '${uid}'`)
    return tx.query(sql)
  })
}

beforeAll(async () => {
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    insert into auth.users values ('${ME}'), ('${OTHER}');
  `)
  const dir = new URL('../supabase/migrations/', import.meta.url)
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'))
  await as('authenticated', ME, `insert into scores (component_id, score) values ('X-1', 87.5)`)
}, 60_000)

it('lets owners read, change and delete their scores', async () => {
  await as('authenticated', ME, `insert into scores (user_id, component_id, score) values ('${ME}', 'X-1', 91)
    on conflict (user_id, component_id) do update set score = excluded.score`)
  expect((await as('authenticated', ME, 'select score from scores')).rows).toEqual([{ score: '91.00' }])
  await as('authenticated', ME, `insert into scores (component_id, score) values ('X-2', 0)`)
  expect((await as('authenticated', ME, `delete from scores where component_id = 'X-2'`)).affectedRows).toBe(1)
})

it('hides scores from other accounts', async () => {
  expect((await as('authenticated', OTHER, 'select * from scores')).rows).toEqual([])
  expect((await as('authenticated', OTHER, 'update scores set score = 1')).affectedRows).toBe(0)
  expect((await as('authenticated', OTHER, 'delete from scores')).affectedRows).toBe(0)
})

it('blocks writing into someone else’s account', async () => {
  await expect(as('authenticated', OTHER, `insert into scores values ('${ME}', 'X-9', 1)`)).rejects.toThrow(/row-level security/)
  await expect(as('authenticated', ME, `update scores set user_id = '${OTHER}'`)).rejects.toThrow(/row-level security/)
})

it('gives signed-out visitors no access', async () => {
  await expect(as('anon', '', 'select * from scores')).rejects.toThrow(/permission denied/)
  await expect(as('anon', '', `insert into scores values ('${ME}', 'X-9', 1)`)).rejects.toThrow(/permission denied/)
})

it('rejects impossible scores and ids', async () => {
  for (const v of ["'X-3', 101", "'X-3', -1", "'<b>', 50"]) {
    await expect(as('authenticated', ME, `insert into scores (component_id, score) values (${v})`)).rejects.toThrow(/check constraint/)
  }
})

const course = (id: string, more = {}) => {
  const c = { semester: 4, scu: 3, name: 'Software Engineering', components: '[{"id":"x-1","label":"Final exam","weight":100}]', ...more }
  return `insert into courses (id, semester, scu, name, components) values ('${id}', ${c.semester}, ${c.scu}, '${c.name}', '${c.components}')`
}

it('keeps added courses private to their owner', async () => {
  await as('authenticated', ME, course('uaaaaaaaaaa'))
  expect((await as('authenticated', ME, 'select name from courses')).rows).toEqual([{ name: 'Software Engineering' }])
  expect((await as('authenticated', OTHER, 'select * from courses')).rows).toEqual([])
  expect((await as('authenticated', OTHER, `update courses set name = 'x'`)).affectedRows).toBe(0)
  expect((await as('authenticated', OTHER, 'delete from courses')).affectedRows).toBe(0)
  await expect(as('authenticated', ME, `update courses set user_id = '${OTHER}'`)).rejects.toThrow(/row-level security/)
  await expect(as('anon', '', 'select * from courses')).rejects.toThrow(/permission denied/)
  await expect(as('anon', '', course('ubbbbbbbbbb'))).rejects.toThrow(/permission denied/)
  expect((await as('authenticated', ME, 'delete from courses')).affectedRows).toBe(1)
})

it('rejects malformed courses', async () => {
  for (const sql of [
    course('COMP6047001'), course('ucccccccccc', { semester: 15 }), course('ucccccccccc', { scu: 0 }), course('ucccccccccc', { name: '' }),
    course('ucccccccccc', { components: '{}' }), course('ucccccccccc', { components: '[]' }), course('ucccccccccc', { components: '"text"' }),
    course('ucccccccccc', { components: JSON.stringify([{ label: 'x'.repeat(5000) }]) }),
  ])
    await expect(as('authenticated', ME, sql)).rejects.toThrow(/check constraint/)
})
