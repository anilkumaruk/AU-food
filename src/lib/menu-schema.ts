import { z } from "zod";
import type { CustomGroup } from "./types";

const image = z.string().max(1_500_000, "Image is too large").refine((v) => v === "" || v.startsWith("/food/") || /^data:image\/(jpeg|png|webp);base64,/.test(v), "Unsupported image");

const groups = z.array(z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(40),
  required: z.boolean().default(false),
  multi: z.boolean().default(false),
  options: z.array(z.object({ id: z.string().optional(), name: z.string().trim().min(1).max(40), priceDelta: z.number().int().min(0).max(1000).default(0) })).min(1).max(12),
})).max(5).default([]);

export const itemSchema = z.object({
  name: z.string().trim().min(2, "Enter the item name").max(80),
  description: z.string().trim().max(300).default(""),
  price: z.number({ invalid_type_error: "Enter a price" }).int("Use a whole rupee price").min(1, "Price must be at least ₹1").max(5000),
  categoryId: z.string().uuid("Choose a category"),
  image: image.default(""),
  isVeg: z.boolean().default(true),
  enabled: z.boolean().default(true),
  soldOut: z.boolean().default(false),
  allowInstructions: z.boolean().default(true),
  groups,
});

export const itemPatchSchema = itemSchema.partial();

export function normaliseGroups(input: z.infer<typeof groups>): CustomGroup[] {
  return input.map((g) => ({
    id: g.id ?? crypto.randomUUID(), name: g.name, required: g.required, multi: g.multi,
    options: g.options.map((o) => ({ id: o.id ?? crypto.randomUUID(), name: o.name, priceDelta: o.priceDelta })),
  }));
}
