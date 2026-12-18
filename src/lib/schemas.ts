import { z } from "zod";

export const loginSchema = z.object({
  authToken: z.string().trim().min(10, "TAIGA_AUTH_TOKEN tidak valid."),
  userId: z.coerce.number().int().positive("TAIGA_USER_ID harus berupa angka positif."),
});

export const quickTaskSchema = z.object({
  project: z.number().int().positive(),
  user_story: z.number().int().positive(),
  subject: z.string().trim().min(1, "Judul task wajib diisi."),
  status: z.number().int().positive().optional(),
  assign_to_me: z.boolean().default(true),
  attributes_values: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});

export const updateTaskSchema = z.object({
  version: z.number().int().positive(),
  subject: z.string().trim().min(1, "Judul task tidak boleh kosong.").optional(),
  status: z.number().int().positive().optional(),
  assigned_to: z.number().int().positive().nullable().optional(),
  attributes_values: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  attributes_version: z.number().int().positive().optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type QuickTaskInput = z.infer<typeof quickTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
