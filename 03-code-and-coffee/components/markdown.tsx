import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";

// Link keluar dibuka di tab baru; link internal tetap di tab yang sama.
const components: Components = {
  // `node` dikeluarkan supaya tidak ikut jadi atribut <a>
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  a({ href = "", children, node, ...props }) {
    const external = /^https?:\/\//.test(href);
    return (
      <a
        href={href}
        {...props}
        {...(external && { target: "_blank", rel: "noopener noreferrer" })}
      >
        {children}
      </a>
    );
  },
};

/**
 * Render isi artikel (markdown) dengan syntax highlighting di code block.
 * Judul H1 di awal konten dibuang karena halaman artikel sudah menampilkan
 * judul sebagai H1.
 */
export function Markdown({ content }: { content: string }) {
  const body = content.replace(/^\s*#\s+[^\n]*\n/, "");
  return (
    <div className="article-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { detect: false }]]}
        components={components}
      >
        {body}
      </ReactMarkdown>
    </div>
  );
}
