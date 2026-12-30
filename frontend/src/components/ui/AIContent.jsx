import { memo, useEffect, useId, useRef, useState } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import math from "remark-math";
import katex from "rehype-katex";
import "katex/dist/katex.min.css";


const remarkPlugins = [gfm, math];
const rehypePlugins = [[katex, { trust: false, maxSize: 20, maxExpand: 500 }]];

function externalUrl(value) {
  try {
    const url = new URL(value);
    if (["https:", "http:"].includes(url.protocol)) return url.href;
  } catch {
    // Relative and malformed destinations are displayed as text.
  }
  return "";
}

function ScrollableTable({ children }) {
  const region = useRef(null);
  const hintId = useId();
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const box = region.current;
    const measure = () => setOverflow(box.scrollWidth > box.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(box.querySelector("table"));
    measure();
    return () => observer.disconnect();
  }, []);

  return <>
    {overflow && <span id={hintId} className="block text-xs text-muted print:hidden">
      Scroll horizontally to see all columns.
    </span>}
    <div ref={region} className="ai-table" tabIndex={0} role="region" aria-label="Table"
      aria-describedby={overflow ? hintId : undefined}>
      <table>{children}</table>
    </div>
  </>;
}

const components = {
  a: ({ href, children }) => href
    ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
    : <span>{children}</span>,
  img: ({ alt }) => alt || null,
  table: ScrollableTable,
  pre: ({ children }) => <pre tabIndex={0}>{children}</pre>,
};

export default memo(function AIContent({ text }) {
  return (
    <article className="ai-content">
      <Markdown remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins}
        urlTransform={externalUrl} components={components}>{text}</Markdown>
    </article>
  );
});
