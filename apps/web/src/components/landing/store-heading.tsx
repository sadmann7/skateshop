"use client";

function mountHighlight(heading: HTMLHeadingElement) {
  let isActive = true;
  let destroy: (() => void) | undefined;

  async function mount() {
    const base = "/assets/moments";
    const [lib, highlight] = await Promise.all([
      import(/* turbopackIgnore: true */ `${base}/lib.js`),
      import(/* turbopackIgnore: true */ `${base}/word-highlight/moment.js`),
    ]);
    if (!isActive) return;
    const original = Array.from(heading.childNodes, (node) =>
      node.cloneNode(true),
    );
    const animation = highlight.default(heading, {}, lib);
    destroy = () => {
      animation.destroy?.();
      heading.replaceChildren(...original);
      heading.removeAttribute("aria-label");
      heading.classList.remove("mo-wh", "is-done");
      delete heading.dataset.momentMounted;
    };
    heading.dataset.momentMounted = "1";
  }

  void mount().catch(() => heading.classList.add("is-done"));
  return () => {
    isActive = false;
    destroy?.();
  };
}

export function StoreHeading() {
  return (
    <h2
      ref={mountHighlight}
      data-moment="word-highlight"
      className="max-w-[18ch]"
    >
      Choose a name and a{" "}
      <strong className="font-medium text-primary">
        subdomain for your store.
      </strong>
    </h2>
  );
}
