import {
  newPlan,
  paint,
  simulate,
  eligible,
  tools,
  districts,
  createPlanStore,
  importGroveFile,
  comparePlans,
} from "./backend/canopygrid/browser/index.js";

const labels = {
  native_canopy: "Native canopy",
  bioswale: "Engineered bioswale",
  permeable_interlock: "Permeable paving",
  solar_carport: "Solar carport",
  cool_roof: "Cool roof",
  transit_shelter: "Transit shelter",
};
const uses = {
  asphalt_lot: ["Parking lot", "P", "#d6c9cb"],
  dark_roof: ["Building roof", "R", "#c3bad1"],
  arterial_road: ["Road", "═", "#cacac4"],
  housing: ["Housing", "H", "#e7dac7"],
  vacant_lot: ["Vacant land", "V", "#e8e3d1"],
  park: ["Park", "♧", "#bfd8ac"],
  school: ["School", "S", "#edd1b4"],
  transit_hub: ["Transit stop", "T", "#abd2d1"],
};
const number = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 1 });
const money = (n) => "CAD " + number.format(n);
let plan = newPlan(),
  selected = null,
  season = "summer",
  previous = [],
  savedId = null,
  name = "",
  notice = "",
  imported = null;
const store = () => createPlanStore(localStorage);
export function listOptions() {
  return store().list();
}
function start(next, title, id = null) {
  plan = next;
  name = title;
  savedId = id;
  previous = [];
  selected = null;
  notice = "";
  imported = null;
}
export function openOption(id) {
  const saved = store().load(id);
  start(saved.plan, saved.name, id);
}
export function openGrove(file, beds) {
  const result = importGroveFile(file, newPlan(), beds);
  start(result.plan, file.name);
  imported = {
    total: file.items.length,
    skipped: result.skipped,
    items: file.items,
  };
}
function el(tag, text = "", cls = "") {
  const n = document.createElement(tag);
  n.textContent = text;
  n.className = cls;
  return n;
}
function button(text, click, cls = "") {
  const b = el("button", text, cls);
  b.onclick = click;
  return b;
}
function menu(label, values, current, callback) {
  const wrap = el("label", label + " "),
    select = el("select");
  for (const [value, title] of values) select.add(new Option(title, value));
  select.value = current;
  select.onchange = () => callback(select.value);
  wrap.append(select);
  return wrap;
}
export function renderPlanner(main) {
  const result = simulate(plan);
  const draw = () => renderPlanner(main);
  const heading = el("div", "", "plan-heading"),
    controls = el("div", "", "plan-tools");
  controls.append(
    menu(
      "Season",
      [
        ["summer", "Summer heatwave"],
        ["winter", "Winter snowmelt"],
      ],
      season,
      (value) => {
        season = value;
        draw();
      },
    ),
  );
  heading.append(el("h1", districts[plan.district].name), controls);
  const layout = el("div", "", "plan-layout"),
    site = el("section", "", "panel"),
    grid = el("div", "", "plan-map");
  const caption = el("div", "", "map-caption");
  caption.append(el("h2","District plan"), el("small","Illustrative site · 20 m parcels"));
  site.append(caption);
  function inspect(id, fromSidebar = false) {
    selected = id;
    notice = "";
    draw();
    const cell = main.querySelector('.plan-map [aria-pressed="true"]');
    cell.focus({preventScroll:true});
    if (fromSidebar) cell.scrollIntoView({block:"nearest"});
  }
  for (const { parcel } of result.rows) {
    const [title,,color] = uses[parcel.use], edit = plan.edits[parcel.id];
    const b = button("", () => inspect(parcel.id));
    b.dataset.use = parcel.use;
    b.dataset.parcel = parcel.id;
    b.style.setProperty("--land", color);
    if (edit) b.append(el("span","✓","map-upgrade"));
    b.title = title + " · " + parcel.id + (edit ? " · " + labels[edit] : "");
    b.setAttribute("aria-label", b.title);
    b.setAttribute("aria-pressed", String(selected === parcel.id));
    b.dataset.selected = String(selected === parcel.id);
    b.tabIndex = parcel.id === (selected ?? "p0") ? 0 : -1;
    b.onkeydown = (e) => {
      const steps = {
        ArrowLeft: -1,
        ArrowRight: 1,
        ArrowUp: -12,
        ArrowDown: 12,
      };
      if (Object.hasOwn(steps, e.key)) {
        e.preventDefault();
        const index = parcel.row * 12 + parcel.col + steps[e.key];
        grid.children[index]?.focus();
      }
    };
    grid.append(b);
  }
  const legend = el("ul","","map-legend");
  for (const [title,,color] of Object.values(uses)) {
    const item = el("li"), swatch = el("i");
    swatch.style.backgroundColor = color;
    item.append(swatch,document.createTextNode(title));
    legend.append(item);
  }
  legend.append(el("li","✓ Upgraded"));
  site.append(grid,legend);
  const side = el("section", "", "plan-inspector"),
    row = result.rows.find((r) => r.parcel.id === selected);
  if (!row)
    side.append(
      el("h2", "Inspect a parcel"),
      el(
        "p",
        "Select a site on the map to inspect its land use, compare runoff, and apply an upgrade.",
        "plan-guide",
      ),
    );
  else {
    const { parcel, baseline, proposal } = row,
      current = plan.edits[selected];
    side.append(
      el("h2", uses[parcel.use][0] + " · " + selected),
      el("p", parcel.areaM2 + " m² · Drains to " + parcel.watershed),
    );
    const summer = season === "summer",
      metric = summer ? "summerRunoffL" : "winterRunoffL";
    const values = el("div", "", "plan-results");
    values.append(
      el("span", summer ? "Summer storm runoff" : "Winter thaw runoff"),
      el(
        "strong",
        number.format(baseline[metric]) +
          " L → " +
          number.format(proposal[metric]) +
          " L",
      ),
      el(
        "small",
        summer
          ? plan.climate.stormMmHr + " mm rain in one hour"
          : plan.climate.snowCm +
              " cm snowpack · " +
              plan.climate.thawMmDay +
              " mm/day thaw",
      ),
    );
    side.append(
      values,
      el(
        "p",
        summer
          ? "Modeled surface temperature: " +
              number.format(baseline.surfaceC) +
              " → " +
              number.format(proposal.surfaceC) +
              " °C"
          : "Potential seasonal chloride: " +
              number.format(baseline.chlorideKgSeason) +
              " → " +
              number.format(proposal.chlorideKgSeason) +
              " kg",
      ),
    );
    side.append(
      el(
        "p",
        current
          ? "Applied: " +
              labels[current] +
              ". Switch seasons to test the same design."
          : "Choose an upgrade to see its cost and effect.",
        "plan-guide",
      ),
    );
    const actions = el("div", "", "plan-actions");
    function apply(tool) {
      try {
        const next = paint(plan, selected, tool);
        previous.push(plan);
        plan = next;
        notice = "";
        draw();
      } catch (e) {
        notice = e.message;
        draw();
      }
    }
    for (const [id, t] of Object.entries(tools)) {
      if (!eligible(id, parcel.use)) continue;
      const b = button(
        "Apply " + labels[id].toLowerCase() + " · " + money(t.cost),
        () => apply(id),
      );
      b.disabled = current === id;
      actions.append(b);
    }
    if (current) actions.append(button("Revert parcel", () => apply(null)));
    side.append(actions);
  }
  const undo = button("Undo last edit", () => {
    plan = previous.pop();
    notice = "Edit undone.";
    draw();
  });
  undo.disabled = !previous.length;
  side.append(
    el(
      "p",
      money(result.spentCAD) +
        " spent · " +
        money(result.remainingCAD) +
        " available",
    ),
    undo,
  );
  const changes = el("aside","","plan-sidebar");
  changes.setAttribute("aria-label","Plan changes");
  const entries = Object.entries(plan.edits);
  const changesTitle = el("h2","Plan changes");
  changesTitle.append(el("span",String(entries.length),"change-count"));
  changes.append(changesTitle);
  if (!entries.length) changes.append(el("p","Your upgrades will appear here. Select a parcel to begin.","change-empty"));
  else {
    const list = el("ol","","change-list");
    for (const [id, upgrade] of entries) {
      const item = el("li");
      const jump = button("",()=>inspect(id,true));
      jump.setAttribute("aria-pressed",String(id===selected));
      jump.append(el("b",labels[upgrade]),el("small","Parcel "+id.slice(1)+" · "+money(tools[upgrade].cost)));
      item.append(jump);
      list.append(item);
    }
    changes.append(list);
  }
  changes.append(side);
  layout.append(site, changes);
  const save = el("section", "", "panel plan-save"),
    bar = el("div", "", "plan-actions"),
    field = el("input");
  field.value = name;
  field.placeholder = "e.g. Speers option A";
  field.setAttribute("aria-label", "Option name");
  field.oninput = () => {
    name = field.value;
  };
  function persist(copy) {
    try {
      const record = copy
        ? store().save(name, plan)
        : store().update(savedId, name, plan);
      savedId = record.id;
      name = record.name;
      notice = "Saved " + name + " on this browser.";
    } catch (error) {
      notice = error.message;
    }
    draw();
  }
  const update = button("Save changes", () => persist(false));
  update.disabled = !savedId;
  bar.append(
    field,
    button("Save as new option", () => persist(true), "primary"),
    update,
  );
  save.append(
    el("h2", "Design options"),
    el("p", "Save a new option to compare it with your original."),
    bar,
  );
  const others = listOptions().filter((r) => r.id !== savedId);
  if (others.length) {
    const comparison = el("p");
    save.append(
      menu(
        "Compare with",
        [["", "Choose saved option"], ...others.map((r) => [r.id, r.name])],
        "",
        (id) => {
          if (!id) {
            comparison.textContent = "";
            return;
          }
          const { delta } = comparePlans(store().load(id).plan, plan);
          comparison.textContent = delta
            ? "Current minus saved: " +
              money(delta.spentCAD) +
              " · summer runoff " +
              number.format(delta.summerRunoffL) +
              " L · winter runoff " +
              number.format(delta.winterRunoffL) +
              " L"
            : "Choose options with matching districts and climate settings to compare changes.";
        },
      ),
      comparison,
    );
  }
  const status = el("p", notice);
  status.setAttribute("role", "status");
  save.append(status);
  main.replaceChildren(heading);
  if (imported) {
    const info = el("details"),
      summary = el(
        "summary",
        imported.total -
          imported.skipped.length +
          " of " +
          imported.total +
          " design objects modeled · Import details",
      );
    info.append(summary);
    for (const { index, reason } of imported.skipped) {
      const type =
        ["Tree", "Planting bed", "Bench", "Pond"][imported.items[index]?.t] ||
        "Object";
      info.append(el("p", type + " #" + (index + 1) + " — " + reason));
    }
    main.append(info);
  }
  main.append(layout, save);
}
