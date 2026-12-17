import "server-only";
import { neon } from "@neondatabase/serverless";
import { makeStore, type Query, type Store } from "./store";

let store: Promise<Store> | null = null;

/** Null until a database is connected. The game then runs on this device only. */
export function getStore(): Promise<Store> | null {
  if (store) return store;
  let q: Promise<Query> | null = null;
  const url = process.env.DATABASE_URL;
  if (url) {
    const sql = neon(url);
    q = Promise.resolve((text, params = []) => sql.query(text, params) as unknown as Promise<never>);
  } else if (process.env.NODE_ENV !== "production" && process.env.ONEKICK_DEV_DB) {
    q = import("@electric-sql/pglite").then(({ PGlite }) => {
      const db = new PGlite();
      return async (text, params = []) => (await db.query(text, params)).rows as never;
    });
  }
  if (!q) return null;
  store = q.then(makeStore);
  store.catch(() => { store = null; });
  return store;
}
