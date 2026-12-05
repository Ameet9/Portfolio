// Plain object (no imports) so tests need no React plugin. Pure logic only, run in Node.
export default {
  test: { environment: 'node', globals: true, include: ['src/**/*.test.ts'] },
};
