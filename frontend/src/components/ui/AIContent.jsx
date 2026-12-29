import { memo } from "react";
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

const components = {
  a: ({ href, children }) => href
    ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
    : <span>{children}</span>,
  img: ({ alt }) => alt || null,
  table: ({ children }) => (
    <div className="ai-table" tabIndex={0} role="region" aria-label="Table">
      <table>{children}</table>
    </div>
  ),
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
