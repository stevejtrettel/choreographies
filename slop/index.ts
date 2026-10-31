// Lists the pages in slop/ (one per folder with a meta.json).
import "../viz/viz.css";

const metas = import.meta.glob<{ title: string; description: string }>("./*/meta.json", { eager: true, import: "default" });
document.body.style.cssText = "font: 14px/1.4 system-ui, sans-serif; margin: 24px; background: var(--surface); color: var(--text)";
const list = document.getElementById("pages")!;
for (const [path, meta] of Object.entries(metas)) {
  const name = path.split("/")[1]!, li = document.createElement("li"), a = document.createElement("a");
  a.href = `./${name}/`;
  a.textContent = meta.title;
  li.append(a, document.createTextNode(`: ${meta.description}`));
  list.append(li);
}
