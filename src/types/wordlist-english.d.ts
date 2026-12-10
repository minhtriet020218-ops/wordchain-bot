declare module 'wordlist-english' {
  /** Khoá dạng "english/10", "english/american/70", ... */
  const wordlist: Record<string, string[] | undefined>;
  export default wordlist;
}
