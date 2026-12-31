// Preloaded into a test server (`node --import`): every outbound request fails
// and says where it was going, so a test can tell "asked online" from "did not".
globalThis.fetch = async (url) => { throw new Error(`outbound request blocked: ${new URL(url).host}`); };
