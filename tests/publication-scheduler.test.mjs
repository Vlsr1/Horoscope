import assert from "node:assert/strict";
import { test } from "node:test";
import { startPublicationScheduler } from "../web/backend/services/publication-scheduler.mjs";

test("schedules Moscow noon and performs an immediate startup check", async () => {
  let runs = 0;
  let stopped = 0;
  let noon;
  const scheduler = startPublicationScheduler({
    schedule(expression, task, options) {
      assert.equal(expression, "0 12 * * *");
      assert.equal(options.timezone, "Europe/Moscow");
      noon = task;
      return { stop() { stopped += 1; } };
    },
    runAutomatic: async () => { runs += 1; },
  });
  await scheduler.startup;
  assert.equal(runs, 1);
  await noon();
  assert.equal(runs, 2);
  scheduler.stop();
  assert.equal(stopped, 1);
  await noon();
  assert.equal(runs, 2);
});

test("reports a rejected run without preventing the next scheduled check", async () => {
  let noon;
  let runs = 0;
  let failures = 0;
  const scheduler = startPublicationScheduler({
    schedule(_expression, task) {
      noon = task;
      return { stop() {} };
    },
    runAutomatic: async () => {
      runs += 1;
      if (runs === 1) {
        throw new Error("test failure");
      }
    },
    onError: () => { failures += 1; },
  });
  await scheduler.startup;
  await noon();
  assert.equal(failures, 1);
  assert.equal(runs, 2);
  scheduler.stop();
});
