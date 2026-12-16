(() => {
  const showEvent = (eventName) => {
    const root = document.querySelector(".bc-root");
    if (!root || !["FOUR", "SIX", "WICKET"].includes(eventName)) return;
    root.dataset.bcEvent = eventName.toLowerCase();
    root.classList.remove("bc-event-active");
    requestAnimationFrame(() => root.classList.add("bc-event-active"));
    window.setTimeout(() => {
      root.classList.remove("bc-event-active");
      delete root.dataset.bcEvent;
    }, 3400);
  };

  window.addEventListener("jamcric:broadcast-event", (event) => {
    showEvent(event.detail?.event);
  });

  window.JamCricBroadcastController = { trigger: showEvent };
})();
