export function startPublicationScheduler({ schedule, runAutomatic, onError = () => {} }) {
  let stopped = false;
  async function checkPublication() {
    if (stopped) {
      return;
    }
    try {
      await runAutomatic();
    } catch {
      onError();
    }
  }

  const task = schedule("0 12 * * *", checkPublication, { timezone: "Europe/Moscow" });
  return {
    startup: checkPublication(),
    stop() {
      stopped = true;
      return task.stop();
    },
  };
}
