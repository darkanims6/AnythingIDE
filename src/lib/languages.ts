import type { Extension } from "@codemirror/state";
import { cpp } from "@codemirror/lang-cpp";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import { rust } from "@codemirror/lang-rust";
import { sql } from "@codemirror/lang-sql";
import { xml } from "@codemirror/lang-xml";
import { yaml } from "@codemirror/lang-yaml";

const languageByExtension: Record<string, { name: string; load: () => Extension }> = {
  c: { name: "C", load: cpp },
  cc: { name: "C++", load: cpp },
  cpp: { name: "C++", load: cpp },
  css: { name: "CSS", load: css },
  h: { name: "C/C++ Header", load: cpp },
  hpp: { name: "C++ Header", load: cpp },
  html: { name: "HTML", load: html },
  java: { name: "Java", load: java },
  js: { name: "JavaScript", load: () => javascript() },
  jsx: { name: "JavaScript JSX", load: () => javascript({ jsx: true }) },
  json: { name: "JSON", load: json },
  md: { name: "Markdown", load: markdown },
  mjs: { name: "JavaScript", load: () => javascript() },
  py: { name: "Python", load: python },
  rs: { name: "Rust", load: rust },
  sql: { name: "SQL", load: sql },
  ts: { name: "TypeScript", load: () => javascript({ typescript: true }) },
  tsx: { name: "TypeScript JSX", load: () => javascript({ typescript: true, jsx: true }) },
  xml: { name: "XML", load: xml },
  yaml: { name: "YAML", load: yaml },
  yml: { name: "YAML", load: yaml },
};

export function languageForPath(path: string | null) {
  const extension = path?.split(".").pop()?.toLowerCase() ?? "";
  return languageByExtension[extension] ?? { name: "Plain Text", load: () => [] };
}
