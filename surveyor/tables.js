// Regenerate only the data tables. Interpretation is reviewed independently.
const fs = require("node:fs");
const path = require("node:path");
const { study } = require("./study");
const { windCases, assumptions, sampleSeconds } = require("./protocol.json");
function table(title, headers, rows) {
  const cell = (text, i) =>
    i === 0 ? '<th scope="row">' + text + "</th>" : "<td>" + text + "</td>";
  return [
    "<table><caption>" + title + "</caption>",
    "<thead><tr>" +
      headers.map((h) => '<th scope="col">' + h + "</th>").join("") +
      "</tr></thead><tbody>",
    ...rows.map((row) => "<tr>" + row.map(cell).join("") + "</tr>"),
    "</tbody></table>",
  ].join("\n");
}
function render(html, { arcs, rows }) {
  function replace(id, content) {
    const start = "<!-- " + id + " -->",
      end = "<!-- end " + id + " -->";
    if (!html.includes(start) || !html.includes(end)) throw new Error(id);
    html =
      html.slice(0, html.indexOf(start) + start.length) +
      "\n" +
      content +
      "\n" +
      html.slice(html.indexOf(end));
  }
  function checkpoints(group, format) {
    return [...sampleSeconds]
      .reverse()
      .map((seconds, i) => {
        const content = format(
          rows.filter((r) => r.group === group && r.seconds === seconds),
          seconds,
        );
        return i
          ? "<details><summary>" +
              seconds +
              " seconds · " +
              group.toLowerCase() +
              "</summary>\n" +
              content +
              "\n</details>"
          : content;
      })
      .join("\n");
  }
  replace(
    "sensitivity",
    checkpoints("Sensitivity", (data, t) =>
      table(
        "Cells at or above threshold · " + t + " s",
        ["Wind", "Base", "Narrow", "Wide", "No bank loss"],
        Object.entries(windCases).map(([name, v]) => [
          name + "<br>(" + v.join(", ") + ")",
          ...Object.keys(assumptions).map(
            (model) =>
              data.find((r) => r.wind === name && r.model === model).count,
          ),
        ]),
      ),
    ),
  );
  replace(
    "refinement",
    checkpoints("Refinement", (data, t) =>
      ["Calm", "Published"]
        .map((name) =>
          table(
            name + " · " + t + " s",
            ["Step (ms)", "Cells", "Mean difference", "Flips"],
            data
              .filter((r) => r.wind === name)
              .map((r) => [r.ms, r.count, r.mae.toFixed(5), r.flips]),
          ),
        )
        .join("\n"),
    ),
  );
  replace(
    "arc",
    table(
      "Constant bank · 10 s",
      ["Step (ms)", "Error (m)", "Order"],
      arcs.map((a) => [a.ms, a.error.toFixed(4), a.order?.toFixed(5) ?? "—"]),
    ),
  );
  return html;
}
const file = path.join(__dirname, "results.html");
if (require.main === module)
  fs.writeFileSync(file, render(fs.readFileSync(file, "utf8"), study()));
module.exports = { render };
