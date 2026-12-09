import { test as base } from "@playwright/test";

export { expect } from "@playwright/test";

let nextClient = 0;

/**
 * Every test comes from its own client address. The app limits sign-ins per address (10 in 60 s and a lockout after
 * 5 wrong passwords, see @mi/auth); one shared address would let the tests trip over that limit instead of testing the app. Each worker
 * process (one per browser, and a new one after a failure) has its own range, since its counter starts over.
 */
export const test = base.extend({
  extraHTTPHeaders: async ({}, use, testInfo) => {
    nextClient += 1;
    await use({ "x-real-ip": `10.${(testInfo.workerIndex % 250) + 1}.${Math.floor(nextClient / 250)}.${(nextClient % 250) + 1}` });
  },
});
