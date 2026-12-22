// TypeScript wants this helper type to exist; it plays no part in the scripts.
type Extract<T, U> = T extends U ? T : never;
