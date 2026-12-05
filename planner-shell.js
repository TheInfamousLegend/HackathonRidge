import {
  renderPlanner,
  renderImpact,
  renderSavedPlans,
  renderMethodology,
  exportCurrentBrief,
} from "./planner.js";

const pages = {
  planner: ["Planner", "CanopyGrid Planner"],
  impact: ["District impact", "District impact"],
  saved: ["Saved plans", "Saved plans"],
  methodology: ["Methodology", "Methodology"],
};
const main = document.querySelector("#content");
const nav = document.querySelector(".app-header nav");

for (const [id, [label]] of Object.entries(pages)) {
  const link = document.createElement("a");
  link.href = `#${id}`;
  link.textContent = label;
  nav.append(link);
}

document.querySelector("#export-brief").addEventListener("click", exportCurrentBrief);

function render() {
  const requested = location.hash.slice(1);
  const page = Object.hasOwn(pages, requested) ? requested : "planner";
  if (requested !== page) history.replaceState(null, "", `#${page}`);

  document.title = `${pages[page][1]} · CanopyGrid`;
  for (const link of nav.children) {
    if (link.hash === `#${page}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  if (page === "planner") renderPlanner(main);
  else if (page === "impact") renderImpact(main);
  else if (page === "saved") renderSavedPlans(main);
  else renderMethodology(main);
}

window.addEventListener("hashchange", render);
render();
