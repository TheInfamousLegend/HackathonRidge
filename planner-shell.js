import {
  renderPlanner,
  renderImpact,
  renderSavedPlans,
  renderMethodology,
  exportCurrentBrief,
  copyPlanLink,
  loadSharedPlan,
  startDemoTour,
  renderDemoTour,
} from "./planner.js";

const pages = {
  planner: ["Planner", "CanopyGrid Planner"],
  impact: ["District impact", "District impact"],
  saved: ["Saved plans", "Saved plans"],
  methodology: ["Methodology", "Methodology"],
};
const main = document.querySelector("#content");
const nav = document.querySelector(".app-header nav");
let lastHash = null;

for (const [id, [label]] of Object.entries(pages)) {
  const link = document.createElement("a");
  link.href = `#${id}`;
  link.textContent = label;
  link.id = `nav-${id}`;
  nav.append(link);
}

document.querySelector("#export-brief").addEventListener("click", exportCurrentBrief);
document.querySelector("#copy-plan-link").addEventListener("click", copyPlanLink);
document.querySelector("#demo-tour").addEventListener("click", startDemoTour);

function render() {
  const requested = location.hash.slice(1);
  const isSharedPlan = requested.startsWith("plan=");
  if (isSharedPlan && requested !== lastHash) loadSharedPlan(requested.slice(5));
  const page = isSharedPlan
    ? "planner"
    : Object.hasOwn(pages, requested)
      ? requested
      : "planner";
  if (!isSharedPlan && requested !== page) history.replaceState(null, "", `#${page}`);
  lastHash = requested;

  document.title = `${pages[page][1]} · CanopyGrid`;
  for (const link of nav.children) {
    if (link.hash === `#${page}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  if (page === "planner") renderPlanner(main);
  else if (page === "impact") renderImpact(main);
  else if (page === "saved") renderSavedPlans(main);
  else renderMethodology(main);
  renderDemoTour();
}

window.addEventListener("hashchange", render);
render();
