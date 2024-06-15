// setupFetch.js
(async () => {
    const fetch = (await import('node-fetch')).default;
    // global.Headers = fetch.Headers;
    // global.fetch = fetch;
})();