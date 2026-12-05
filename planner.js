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
  site.append(
    el("h2", "Site plan"),
    el("p", "Illustrative district · Each square is 20 × 20 m"),
  );
  for (const { parcel } of result.rows) {
    const [title, symbol, color] = uses[parcel.use],
      edit = plan.edits[parcel.id];
    const b = button(edit ? "✓" : symbol, () => {
      selected = parcel.id;
      notice = "";
      draw();
      main.querySelector('[data-selected="true"]').focus();
    });
    b.style.backgroundColor = edit ? "#acf7c1" : color;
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
  site.append(
    grid,
    el(
      "small",
      Object.values(uses)
        .map(([title, symbol]) => symbol + " " + title)
        .join(" · ") + " · ✓ Upgraded",
    ),
  );
  const side = el("section", "", "panel plan-sidebar"),
    row = result.rows.find((r) => r.parcel.id === selected);
  if (!row)
    side.append(
      el("h2", "Inspect a parcel"),
      el(
        "p",
        "Select a parcel to see its size, surface, and drainage. For the demo, choose a parking lot marked P.",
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
  layout.append(site, side);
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
