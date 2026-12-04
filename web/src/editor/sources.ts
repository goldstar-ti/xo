// The mounted Markdown editors, so one key can switch all of them between the formatted and the text view.
const mounted = new Set<() => void>();

/** Registers an editor's source toggle while it is mounted. Returns the function that removes it. */
export function registerSource(toggle: () => void): () => void {
  mounted.add(toggle);
  return () => {
    mounted.delete(toggle);
  };
}

/** Switches every mounted editor between the formatted and the Markdown text view; false when none is mounted. */
export function toggleAllSource(): boolean {
  if (!mounted.size) return false;
  [...mounted].forEach((toggle) => toggle());
  return true;
}
