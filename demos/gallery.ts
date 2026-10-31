// Gallery: one card per demos/<name>/meta.json (unless the meta says "hidden": true;
// hidden demos still build and stay reachable at their URL).

interface Meta { title: string; description: string; order?: number; hidden?: boolean }

const metas = import.meta.glob<Meta>("./*/meta.json", { eager: true, import: "default" });
const cards = Object.entries(metas)
  .map(([path, meta]) => ({ name: path.split("/")[1]!, ...meta }))
  .filter((c) => !c.hidden)
  .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.title.localeCompare(b.title));

const list = document.getElementById("cards")!;
for (const c of cards) {
  const li = document.createElement("li"), a = document.createElement("a");
  li.className = "card";
  a.href = `./${c.name}/`;
  const h = document.createElement("h2"), p = document.createElement("p"), path = document.createElement("p");
  h.textContent = c.title;
  p.textContent = c.description;
  path.className = "path";
  path.textContent = `demos/${c.name}/`;
  a.append(h, p, path);
  li.append(a);
  list.append(li);
}
