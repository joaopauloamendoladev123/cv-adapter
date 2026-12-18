// Limpa o HTML do CV editado pelo usuário antes de guardar ou mostrar: só a marcação simples do CV,
// sem scripts, estilos, links, imagens ou atributos (exceto class).
const ALLOWED = new Set(["h1", "h2", "h3", "p", "ul", "ol", "li", "strong", "b", "em", "i", "br", "div", "span", "section", "header",
  "table", "thead", "tbody", "tr", "td", "th"]);
const DROP = new Set(["script", "style", "iframe", "object", "embed", "link", "meta", "img", "svg", "video", "audio", "form", "input", "button", "textarea", "select", "template"]);

export function sanitizeCvHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const clean = (el: Element) => {
    for (const child of [...el.children]) {
      const tag = child.tagName.toLowerCase();
      if (DROP.has(tag)) { child.remove(); continue; }
      clean(child);
      if (!ALLOWED.has(tag)) { child.replaceWith(...child.childNodes); continue; }
      for (const a of [...child.attributes]) if (a.name !== "class") child.removeAttribute(a.name);
      const cls = child.getAttribute("class");
      if (cls !== null) child.setAttribute("class", cls.replace(/[^\w\s-]/g, ""));
    }
  };
  clean(doc.body);
  return doc.body.innerHTML;
}
