import { z } from "zod";
import { forms } from "../forms.js";
import { ensure, id } from "./db.js";
const spec = {
  area: z.string().trim().min(1).max(4000),
  text: z.string().trim().min(1).max(180),
  url: z.url({ protocol: /^https?$/ }).max(800),
  email: z.string().trim().toLowerCase().email().max(200),
  mentors: z.uuid(),
  date: z.iso.date(),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  "datetime-local": z.iso.datetime(),
  checkbox: z.boolean(),
  score: z.number().int().min(1).max(10),
  percent: z
    .number()
    .min(0)
    .max(100)
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-7),
  money: z
    .number()
    .min(0)
    .max(1e10)
    .refine(
      (n) => Math.round(n*100)/100 === n,
      "Use at most two decimal places.",
    ),
  number: z.number().int().min(1).max(100000),
};
export function parse(kind, b) {
  const data = {};
  for (const [k, l, type = "text", optional] of forms[kind]) {
    if (k === "file") continue;
    if (optional && (b[k] == null || b[k] === "")) {
      data[k] = type === "checkbox" ? false : "";
      continue;
    }
    const parsed = (Array.isArray(type) ? z.enum(type) : spec[type]).safeParse(
      b[k],
    );
    ensure(parsed.success, "Check the " + l.toLowerCase() + " field.", 400);
    data[k] = parsed.data;
  }
  if (typeof data.min === "number" && typeof data.max === "number")
    ensure(data.min <= data.max, "Maximum must be at least the minimum.", 400);
  return data;
}
export async function upload(s, file, image = false, previous) {
  if (!file) return previous || "";
  const ext = file.originalname.split(".").pop().toLowerCase();
  const signatures = {
    jpg: "ffd8ff",
    jpeg: "ffd8ff",
    png: "89504e470d0a1a0a",
    webp: "52494646",
    pdf: "255044462d",
    doc: "d0cf11e0a1b11ae1",
    docx: "504b0304",
    xlsx: "504b0304",
    pptx: "504b0304",
    xls: "d0cf11e0a1b11ae1",
    ppt: "d0cf11e0a1b11ae1",
  };
  const types = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
  };
  const buf = file.buffer;
  const part = {
    docx: "word/document.xml",
    xlsx: "xl/workbook.xml",
    pptx: "ppt/presentation.xml",
  }[ext];
  ensure(
    Object.hasOwn(signatures, ext) &&
      image === !!types[ext] &&
      buf.toString("hex", 0, 8).startsWith(signatures[ext]) &&
      (!part || buf.includes(part)) &&
      (ext !== "webp" || buf.toString("ascii", 8, 12) === "WEBP"),
    "Unsupported file or incorrect file extension.",
    400,
  );
  if (!image)
    ensure(file.size <= 5242880, "Documents must be 5 MB or smaller.", 400);
  if (previous) await s.remove("blobs", { _id: previous });
  const key = id();
  await s.add("blobs", {
    _id: key,
    name: file.originalname.replace(/[^a-zA-Z0-9_. -]/g, "_").slice(-120),
    mime: types[ext] || "application/octet-stream",
    bytes: buf,
  });
  return key;
}
