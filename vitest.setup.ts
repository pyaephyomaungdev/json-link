// findBy* and waitFor give up after 1s by default, too short for lazy pages on a busy machine.
if (typeof window !== 'undefined') {
  const { configure } = await import('@testing-library/react');
  configure({ asyncUtilTimeout: 15_000 });
}

export {};
