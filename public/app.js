const form = document.querySelector("#launch");
const key = document.querySelector("#key");
const button = document.querySelector("#open");
const play = document.querySelector("#play");
const status = document.querySelector("#status");
const gated = document.body.dataset.gated === "true";
let access = "";

document.querySelector("#lock").hidden = !gated;

play.addEventListener("click", () => {
  for (const frame of document.querySelectorAll(".panel iframe")) {
    const url = new URL(frame.src);
    url.searchParams.set("clock", "fallback");
    url.searchParams.set("step", "4");
    frame.src = url;
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  button.disabled = true;
  status.dataset.error = "false";
  status.textContent = "Opening both previews…";
  try {
    const response = await fetch("/api/previews", {
      method: "POST",
      headers: { "x-repro-key": key.value || access },
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);

    for (const variant of ["bug", "fix"]) {
      const panel = document.querySelector(`#${variant}`);
      const frame = panel.querySelector("iframe");
      const link = panel.querySelector("a");
      frame.src = result[variant].url;
      link.href = result[variant].url;
      panel.querySelector(".panel-empty").hidden = true;
      link.hidden = false;
      frame.hidden = false;
    }
    access = key.value || access;
    key.value = "";
    document.querySelector("#lock").hidden = true;
    const count = document.querySelector("#trace-count");
    count.textContent = new Intl.NumberFormat("en-US").format(result.bug.steps) + " actions replayed per build";
    count.hidden = false;
    document.querySelector("#replay-history").hidden = false;
    document.querySelector("#trace-fingerprint").textContent = "SHA-256 " + result.bug.fingerprint.slice(0, 12);
    document.querySelector("#trace-link").href = new URL("/trace.json", result.bug.url);
    play.hidden = false;
    button.classList.add("secondary");
    status.textContent = "Both previews ready";
    button.firstChild.textContent = "Reopen repro ";
  } catch (error) {
    status.dataset.error = "true";
    status.textContent = error.message;
    document.querySelector("#lock").hidden = !gated;
  } finally {
    button.disabled = false;
  }
});
