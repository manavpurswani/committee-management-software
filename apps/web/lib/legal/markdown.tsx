import Link from "next/link";
import type { ReactNode } from "react";

// A deliberately small Markdown reader for the legal drafts in content/legal:
// headings, paragraphs, bullet lists, tables, rules, **bold**, [links](url) and
// [TODO: ...] markers, which render highlighted so nobody mistakes a draft for a final.
// It builds React elements, never raw HTML.

const INLINE = /(\*\*[^*]+\*\*|\[TODO:[^\]]*\]|\[[^\]]+\]\([^)]+\))/g;

function inline(text: string, keyBase: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    const key = `${keyBase}-${i}`;
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={key}>{inline(part.slice(2, -2), key)}</strong>;
    }
    if (part.startsWith("[TODO:")) {
      return (
        <mark key={key} className="rounded-sm bg-warn/20 px-1 text-neutral-900 dark:text-neutral-100">
          {part}
        </mark>
      );
    }
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const [, label, href] = link;
      return href.startsWith("/") ? (
        <Link key={key} href={href} className="text-accent underline underline-offset-2">
          {label}
        </Link>
      ) : (
        <a key={key} href={href} className="text-accent underline underline-offset-2">
          {label}
        </a>
      );
    }
    return part;
  });
}

const cells = (row: string) =>
  row
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());

export function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/\*\*/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function renderMarkdown(source: string): ReactNode[] {
  const lines = source.split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = `b${i}`;
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.startsWith("### ")) {
      out.push(
        <h3 key={key} className="mt-6 text-base font-semibold text-neutral-900 dark:text-neutral-100">
          {inline(line.slice(4), key)}
        </h3>,
      );
      i++;
    } else if (line.startsWith("## ")) {
      const text = line.slice(3);
      out.push(
        <h2 key={key} id={slugify(text)} className="mt-10 scroll-mt-6 font-display text-2xl font-semibold text-neutral-900 dark:text-neutral-100">
          {inline(text, key)}
        </h2>,
      );
      i++;
    } else if (line.startsWith("# ")) {
      out.push(
        <h1 key={key} className="font-display text-4xl font-semibold text-neutral-900 dark:text-neutral-100">
          {inline(line.slice(2), key)}
        </h1>,
      );
      i++;
    } else if (line.trim() === "---") {
      out.push(<hr key={key} className="my-10 border-neutral-200 dark:border-neutral-800" />);
      i++;
    } else if (line.startsWith("- ")) {
      const items: string[] = [];
      while (i < lines.length && lines[i].startsWith("- ")) items.push(lines[i++].slice(2));
      out.push(
        <ul key={key} className="mt-4 list-disc space-y-2 pl-6">
          {items.map((item, j) => (
            <li key={j}>{inline(item, `${key}-${j}`)}</li>
          ))}
        </ul>,
      );
    } else if (line.startsWith("|")) {
      const rows: string[] = [];
      while (i < lines.length && lines[i].startsWith("|")) rows.push(lines[i++]);
      const [head, , ...body] = rows;
      out.push(
        <div key={key} className="mt-4 overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-neutral-100 dark:bg-neutral-900">
              <tr>
                {cells(head).map((c, j) => (
                  <th key={j} scope="col" className="px-3 py-2 font-semibold">
                    {inline(c, `${key}-h${j}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((row, r) => (
                <tr key={r} className="border-t border-neutral-200 align-top dark:border-neutral-800">
                  {cells(row).map((c, j) => (
                    <td key={j} className="px-3 py-2">
                      {inline(c, `${key}-${r}-${j}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else {
      const para: string[] = [];
      while (i < lines.length && lines[i].trim() && !/^(#|- |\||---)/.test(lines[i])) para.push(lines[i++]);
      out.push(
        <p key={key} className="mt-4">
          {inline(para.join(" "), key)}
        </p>,
      );
    }
  }
  return out;
}
